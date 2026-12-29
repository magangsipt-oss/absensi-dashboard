import { NextResponse } from "next/server";
import { prisma } from "../../../lib/attendance-store";
import { getSessionAdmin } from "../../../lib/admin-session";
import { getAttendanceDayBounds } from "../../../lib/attendance-calendar";
import { assertProductionDatabaseTarget } from "../../../lib/database-safety";
import { parseId } from "../../../lib/finance";

const categories = ["auth", "leave", "finance", "admin"];
const pageSize = 30;

/**
 * Log aktivitas untuk admin. Query: ?category=auth|leave|finance|admin, ?before=<id> (halaman berikutnya).
 * Halaman pertama juga berisi daftar siapa saja yang masuk hari ini (WITA).
 */
export async function GET(request: Request) {
  try {
    await assertProductionDatabaseTarget();
    if (!(await getSessionAdmin())) return NextResponse.json({ error: "Hanya admin." }, { status: 401 });

    const params = new URL(request.url).searchParams;
    const category = params.get("category");
    const before = parseId(params.get("before"));
    const rows = await prisma.activityLog.findMany({
      where: {
        ...(category && categories.includes(category) ? { category } : {}),
        ...(before ? { id: { lt: before } } : {}),
      },
      orderBy: { id: "desc" },
      take: pageSize + 1,
    });
    const items = rows.slice(0, pageSize).map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
    const nextCursor = rows.length > pageSize ? items[items.length - 1].id : null;

    let todayLogins: { actorType: string; actorName: string; lastAt: string; count: number }[] | undefined;
    if (!before) {
      const { start, end } = getAttendanceDayBounds(new Date());
      const grouped = await prisma.activityLog.groupBy({
        by: ["actorType", "actorName"],
        where: { action: "login", createdAt: { gte: start, lt: end } },
        _max: { createdAt: true },
        _count: { _all: true },
      });
      todayLogins = grouped
        .map((group) => ({
          actorType: group.actorType,
          actorName: group.actorName,
          lastAt: group._max.createdAt!.toISOString(),
          count: group._count._all,
        }))
        .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
    }

    return NextResponse.json({ items, nextCursor, todayLogins });
  } catch (error) {
    console.error("Activity request failed:", error);
    return NextResponse.json({ error: "Gagal memuat log aktivitas." }, { status: 500 });
  }
}
