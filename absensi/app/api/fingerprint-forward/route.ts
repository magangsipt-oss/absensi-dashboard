import { NextResponse } from "next/server";
import { assertProductionDatabaseTarget } from "../../../lib/database-safety";
import {
  attendanceScheduleMessage,
  checkScanAgainstToday,
  getFingerprintAttendanceStatus,
} from "../../../lib/attendance-rules";
import { formatAttendanceTime } from "../../../lib/attendance-calendar";
import { prisma } from "../../../lib/attendance-store";

/**
 * Endpoint untuk menerima data sidik jari yang di-forward dari scanner AS608
 * 
 * Body yang diterima:
 * {
 *   fingerprintId: string,
 *   deviceName: string,
 *   timestamp: string (ISO format),
 *   source: string (e.g., "fingerprint-scanner")
 * }
 */

/**
 * Wajib salah satu: `Authorization: Bearer <FINGERPRINT_API_KEY>` atau
 * `x-device-key: <DEVICE_KEY>`. Tanpa kunci yang dikonfigurasi, semua ditolak.
 */
function isAuthorizedForwardRequest(request: Request) {
  const apiKey = process.env.FINGERPRINT_API_KEY;
  if (apiKey && request.headers.get("Authorization") === `Bearer ${apiKey}`) return true;
  const deviceKey = process.env.DEVICE_KEY;
  return Boolean(deviceKey) && request.headers.get("x-device-key") === deviceKey;
}

export async function POST(request: Request) {
  try {
    if (!isAuthorizedForwardRequest(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const payload = await request.json();

    // Handle test connection
    if (payload.test) {
      return NextResponse.json({
        success: true,
        message: "Connection test successful",
        timestamp: new Date().toISOString(),
      });
    }

    try {
      await assertProductionDatabaseTarget();
    } catch (error) {
      console.error("Production database safety check failed:", error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Database safety check failed." },
        { status: 503 }
      );
    }

    const { fingerprintId, deviceName, timestamp, source } = payload;

    if (!fingerprintId) {
      return NextResponse.json(
        { error: "Fingerprint ID is required" },
        { status: 400 }
      );
    }

    // Log fingerprint scan
    console.log(
      `[${new Date().toISOString()}] Fingerprint received from ${deviceName || "Unknown Device"}:`,
      {
        fingerprintId,
        deviceName,
        timestamp,
        source,
      }
    );

    // Try to find attendance record by fingerprint ID
    try {
      // Waktu scan selalu dari server, bukan dari body permintaan.
      const scanTime = new Date();
      const attendanceStatus = getFingerprintAttendanceStatus(scanTime);
      if (!attendanceStatus) {
        return NextResponse.json({ error: attendanceScheduleMessage }, { status: 400 });
      }

      const templateId = /^\d+$/.test(String(fingerprintId)) ? Number(fingerprintId) : NaN;
      if (!Number.isInteger(templateId) || templateId < 1 || templateId > 127) {
        return NextResponse.json({ error: "Fingerprint ID tidak valid" }, { status: 400 });
      }

      const mapping = await prisma.fingerprintMapping.findUnique({
        where: { templateId },
      });

      if (mapping && mapping.employeeId !== null && mapping.employeeId !== undefined) {
        const [employee, scanCheck] = await Promise.all([
          prisma.employee.findUnique({ where: { id: mapping.employeeId }, select: { id: true, name: true } }),
          checkScanAgainstToday(mapping.employeeId, attendanceStatus, scanTime),
        ]);
        if (scanCheck.kind === "rejected") {
          return NextResponse.json({ success: false, error: scanCheck.message }, { status: 400 });
        }

        if (scanCheck.kind === "duplicate") {
          const recentAttendance = scanCheck.record;
          // Log duplikat ke verification log
          await prisma.fingerprintVerificationLog.create({
            data: {
              employeeId: mapping.employeeId,
              deviceId: deviceName,
              templateId,
              status: `${attendanceStatus} (Duplikat diblokir)`,
              note: `${attendanceStatus} sudah tercatat hari ini`,
              verifiedAt: scanTime,
            },
          });

          return NextResponse.json(
            {
              success: true,
              message: `${attendanceStatus} sudah tercatat hari ini`,
              employeeName: employee?.name ?? "Unknown Employee",
              attendanceId: recentAttendance.id,
              skipped: true,
              timestamp: recentAttendance.checkedAt,
            },
            { status: 200 }
          );
        }

        const newAttendance = await prisma.attendanceRecord.create({
          data: {
            employeeId: employee?.id ?? mapping.employeeId,
            name: employee?.name ?? "Unknown Employee",
            time: formatAttendanceTime(scanTime),
            status: attendanceStatus as never,
            note: "-",
            checkedAt: scanTime,
          },
        });

        // Log successful verification
        await prisma.fingerprintVerificationLog.create({
          data: {
            employeeId: mapping.employeeId,
            deviceId: deviceName,
            templateId,
            status: attendanceStatus,
            note: `Terverifikasi dari ${deviceName || "unknown device"}`,
            verifiedAt: scanTime,
          },
        });

        return NextResponse.json(
          {
            success: true,
            message: "Fingerprint recognized and attendance recorded",
            employeeName: employee?.name ?? "Unknown Employee",
            attendanceId: newAttendance.id,
            timestamp: newAttendance.checkedAt,
          },
          { status: 201 }
        );
      }

      // Fingerprint not registered
      const unregisteredLog = await prisma.fingerprintVerificationLog.create({
        data: {
          employeeId: null,
          deviceId: deviceName,
          templateId: typeof templateId === 'number' ? templateId : 0,
          status: "Tidak terdaftar",
          note: "Template ID tidak ditemukan di database",
          verifiedAt: scanTime,
        },
      });

      return NextResponse.json(
        {
          success: false,
          message: "Fingerprint not registered",
          fingerprintId,
          action: "Please register this fingerprint first",
        },
        { status: 404 }
      );
    } catch (dbError) {
      console.error("Database error:", dbError);
      return NextResponse.json(
        {
          success: false,
          error: "Absensi tidak dapat disimpan. Periksa koneksi database lalu kirim ulang.",
        },
        { status: 503 }
      );
    }
  } catch (error) {
    console.error("Error in fingerprint forward endpoint:", error);
    return NextResponse.json(
      {
        error: "Failed to process fingerprint data",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

/**
 * GET endpoint untuk health check
 */
export async function GET() {
  return NextResponse.json({
    status: "online",
    endpoint: "/api/fingerprint-forward",
    method: "POST",
    description: "Endpoint untuk menerima data sidik jari dari AS608",
    timestamp: new Date().toISOString(),
  });
}
