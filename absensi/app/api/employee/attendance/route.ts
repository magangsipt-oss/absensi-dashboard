import { assertProductionDatabaseTarget } from "../../../../lib/database-safety";
import { getCurrentAttendanceMonth, isValidMonth } from "../../../../lib/attendance-calendar";
import { AuthConfigurationError } from "../../../../lib/auth";
import { getEmployeeMonthReport } from "../../../../lib/employee-month";
import { getSessionEmployeeId } from "../../../../lib/employee-session";

/** Rekap bulanan milik pegawai yang sedang masuk. */
export async function GET(request: Request) {
  try {
    await assertProductionDatabaseTarget();
    const employeeId = await getSessionEmployeeId();
    if (!employeeId) return Response.json({ error: "Silakan masuk dulu." }, { status: 401 });

    const month = new URL(request.url).searchParams.get("month") || getCurrentAttendanceMonth();
    if (!isValidMonth(month)) {
      return Response.json({ error: "Parameter month harus berformat YYYY-MM" }, { status: 400 });
    }
    const report = await getEmployeeMonthReport(employeeId, month);
    if (!report) return Response.json({ error: "Pegawai tidak ditemukan" }, { status: 404 });
    return Response.json(report);
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return Response.json({ error: error.message }, { status: 503 });
    }
    throw error;
  }
}
