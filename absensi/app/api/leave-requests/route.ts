import { after, NextResponse } from "next/server";
import { prisma } from "../../../lib/attendance-store";
import { cleanText, isValidDateKey, parseId, toDateKey, withSignedInUser } from "../../../lib/finance";
import type { CurrentUser } from "../../../lib/employee-session";
import {
  formatLeaveRange,
  isLeaveStatus,
  isLeaveType,
  leaveDayCount,
  leaveTypeLabel,
  maxLeaveDays,
} from "../../../lib/leave-types";
import { actorOf, logActivity } from "../../../lib/activity-log";
import { notifyAdmins } from "../../../lib/admin-notify";
import { appBaseUrl } from "../../../lib/mailer";
import { deleteUploadedFile, isAllowedUploadType, maxUploadBytes, saveUploadedFile } from "../../../lib/upload-storage";

const leaveSelect = {
  id: true,
  type: true,
  startDate: true,
  endDate: true,
  holidayDate: true,
  reason: true,
  status: true,
  createdBy: true,
  createdAt: true,
  reviewedBy: true,
  reviewedAt: true,
  reviewNote: true,
  attachmentName: true,
  attachmentMime: true,
  employee: { select: { id: true, name: true, department: true } },
} as const;

type LeaveRow = Awaited<ReturnType<typeof prisma.leaveRequest.findFirstOrThrow<{ select: typeof leaveSelect }>>>;

function serialize(row: LeaveRow) {
  const startDate = toDateKey(row.startDate);
  const endDate = toDateKey(row.endDate);
  return {
    id: row.id,
    employee: row.employee,
    type: row.type,
    startDate,
    endDate,
    days: leaveDayCount(startDate, endDate),
    holidayDate: row.holidayDate ? toDateKey(row.holidayDate) : null,
    reason: row.reason,
    status: row.status,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewNote: row.reviewNote,
    attachment: row.attachmentName ? { name: row.attachmentName, mimeType: row.attachmentMime } : null,
  };
}

/** Contoh: "Sakit Budi Contoh (29 Des 2026 – 30 Des 2026)". */
function describe(row: { type: string; employee: { name: string }; startDate: Date; endDate: Date }) {
  return `${leaveTypeLabel(row.type)} ${row.employee.name} (${formatLeaveRange(toDateKey(row.startDate), toDateKey(row.endDate))})`;
}

function withLeaveUser(handler: (user: CurrentUser) => Promise<Response>) {
  return withSignedInUser(handler, "Gagal memproses pengajuan.", "Leave");
}

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Admin: semua pengajuan. Pegawai: pengajuan miliknya. Query: ?status=PENDING|APPROVED|REJECTED */
export async function GET(request: Request) {
  return withLeaveUser(async (user) => {
    const status = new URL(request.url).searchParams.get("status");
    const owner = user.admin ? {} : { employeeId: user.employeeId! };
    const [rows, grouped, employees] = await Promise.all([
      prisma.leaveRequest.findMany({
        where: { ...owner, ...(isLeaveStatus(status) ? { status } : {}) },
        orderBy: [{ createdAt: "desc" }],
        take: 500,
        select: leaveSelect,
      }),
      prisma.leaveRequest.groupBy({ by: ["status"], where: owner, _count: { _all: true } }),
      user.admin
        ? prisma.employee.findMany({
            where: { fingerprintMappings: { some: {} } },
            orderBy: { name: "asc" },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
    ]);
    const counts = Object.fromEntries(grouped.map((group) => [group.status, group._count._all]));
    return NextResponse.json({ admin: user.admin, requests: rows.map(serialize), counts, employees });
  });
}

/** Buat pengajuan. Form: type, startDate, endDate, holidayDate?, reason, file?, employeeId (khusus admin). */
export async function POST(request: Request) {
  return withLeaveUser(async (user) => {
    const form = await request.formData().catch(() => null);
    if (!form) return bad("Data tidak valid.");
    const type = form.get("type");
    const startDate = form.get("startDate");
    const endDate = form.get("endDate") || startDate;
    const holidayDate = form.get("holidayDate") || null;
    const reason = cleanText(form.get("reason"), 1000);
    const file = form.get("file");

    if (!isLeaveType(type)) return bad("Pilih jenis pengajuan.");
    if (!isValidDateKey(startDate) || !isValidDateKey(endDate)) return bad("Tanggal tidak valid.");
    const days = leaveDayCount(startDate, endDate);
    if (days < 1) return bad("Tanggal selesai tidak boleh sebelum tanggal mulai.");
    if (days > maxLeaveDays) return bad(`Maksimal ${maxLeaveDays} hari per pengajuan.`);
    if (type === "PHL" && !isValidDateKey(holidayDate)) return bad("Isi tanggal hari libur saat Anda masuk kerja.");
    if (holidayDate !== null && !isValidDateKey(holidayDate)) return bad("Tanggal hari libur tidak valid.");
    if (reason.length < 3) return bad("Isi alasan pengajuan.");

    const employeeId = user.admin ? parseId(form.get("employeeId")) : user.employeeId;
    if (!employeeId) return bad("Pilih pegawai.");
    const employee = await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true } });
    if (!employee) return bad("Pegawai tidak ditemukan.", 404);

    const hasFile = file instanceof File && file.size > 0;
    if (hasFile) {
      if (!isAllowedUploadType(file.type)) return bad("Lampiran harus JPG, PNG, WEBP, HEIC, atau PDF.");
      if (file.size > maxUploadBytes) return bad("Ukuran lampiran maksimal 10 MB.");
    }
    const attachmentKey = hasFile ? await saveUploadedFile(Buffer.from(await file.arrayBuffer()), file.type, "leave") : null;

    try {
      const row = await prisma.leaveRequest.create({
        data: {
          employeeId,
          type,
          startDate: new Date(`${startDate}T00:00:00Z`),
          endDate: new Date(`${endDate}T00:00:00Z`),
          holidayDate: type === "PHL" && holidayDate ? new Date(`${holidayDate}T00:00:00Z`) : null,
          reason,
          createdBy: user.name,
          attachmentKey,
          attachmentName: hasFile ? (file.name || "lampiran").slice(0, 200) : null,
          attachmentMime: hasFile ? file.type : null,
        },
        select: leaveSelect,
      });
      await logActivity({
        category: "leave",
        action: "leave_created",
        actor: actorOf(user),
        message: `membuat pengajuan ${describe(row)}`,
        request,
      });
      const pengajuanUrl = `${appBaseUrl(request)}/pengajuan`;
      after(() =>
        notifyAdmins({
          subject: `Pengajuan baru: ${leaveTypeLabel(row.type)} ${row.employee.name}`,
          title: `Pengajuan ${leaveTypeLabel(row.type)} menunggu keputusan`,
          lines: [
            `Pegawai: ${row.employee.name} (${row.employee.department})`,
            `Tanggal: ${formatLeaveRange(toDateKey(row.startDate), toDateKey(row.endDate))} · ${leaveDayCount(toDateKey(row.startDate), toDateKey(row.endDate))} hari`,
            `Alasan: ${row.reason}`,
            `Diajukan oleh ${user.name}${row.attachmentName ? " · ada lampiran surat" : ""}.`,
          ],
          action: { label: "Periksa pengajuan", url: pengajuanUrl },
        })
      );
      return NextResponse.json({ request: serialize(row) });
    } catch (error) {
      if (attachmentKey) await deleteUploadedFile(attachmentKey);
      throw error;
    }
  });
}

/** Admin menyetujui / menolak pengajuan yang masih menunggu. Body: { id, action: "approve"|"reject", note? }. */
export async function PATCH(request: Request) {
  return withLeaveUser(async (user) => {
    if (!user.admin) return bad("Hanya admin yang bisa menyetujui pengajuan.", 403);
    const payload = await request.json().catch(() => ({}));
    const id = parseId(payload.id);
    if (!id) return bad("id tidak valid.");
    if (payload.action !== "approve" && payload.action !== "reject") return bad("Aksi tidak valid.");
    const note = cleanText(payload.note, 500);
    if (payload.action === "reject" && !note) return bad("Isi alasan penolakan.");

    const updated = await prisma.leaveRequest.updateMany({
      where: { id, status: "PENDING" },
      data: {
        status: payload.action === "approve" ? "APPROVED" : "REJECTED",
        reviewedBy: user.name,
        reviewedAt: new Date(),
        reviewNote: note,
      },
    });
    if (updated.count === 0) return bad("Pengajuan tidak ditemukan atau sudah diputuskan.", 409);
    const row = await prisma.leaveRequest.findUniqueOrThrow({ where: { id }, select: leaveSelect });
    const approved = payload.action === "approve";
    await logActivity({
      category: "leave",
      action: approved ? "leave_approved" : "leave_rejected",
      actor: actorOf(user),
      message: `${approved ? "menyetujui" : "menolak"} pengajuan ${describe(row)}${note ? ` — "${note}"` : ""}`,
      request,
    });
    return NextResponse.json({ request: serialize(row) });
  });
}

/** Hapus pengajuan. Pegawai: hanya miliknya yang masih menunggu. Admin: semua. */
export async function DELETE(request: Request) {
  return withLeaveUser(async (user) => {
    const id = parseId(new URL(request.url).searchParams.get("id"));
    if (!id) return bad("id tidak valid.");
    const where = user.admin ? { id } : { id, employeeId: user.employeeId!, status: "PENDING" };
    const row = await prisma.leaveRequest.findFirst({
      where,
      select: { attachmentKey: true, type: true, startDate: true, endDate: true, status: true, employee: { select: { name: true } } },
    });
    if (!row) return bad("Pengajuan tidak ditemukan atau sudah diputuskan.", 404);
    await prisma.leaveRequest.delete({ where: { id } });
    if (row.attachmentKey) await deleteUploadedFile(row.attachmentKey);
    await logActivity({
      category: "leave",
      action: "leave_deleted",
      actor: actorOf(user),
      message: `${user.admin ? "menghapus" : "membatalkan"} pengajuan ${describe(row)}`,
      request,
    });
    return NextResponse.json({ ok: true });
  });
}
