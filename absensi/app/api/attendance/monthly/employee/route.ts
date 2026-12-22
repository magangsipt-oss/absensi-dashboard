import { assertProductionDatabaseTarget } from "../../../../../lib/database-safety";
import { isValidMonth } from "../../../../../lib/attendance-calendar";
import { getEmployeeMonthReport } from "../../../../../lib/employee-month";

export async function GET(request: Request) {
  try {
    await assertProductionDatabaseTarget();
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Database safety check failed." },
      { status: 503 }
    );
  }

  const params = new URL(request.url).searchParams;
  const month = params.get("month") ?? "";
  const employeeId = Number(params.get("employeeId"));
  if (!isValidMonth(month)) {
    return Response.json({ error: "Parameter month harus berformat YYYY-MM" }, { status: 400 });
  }
  if (!Number.isInteger(employeeId) || employeeId < 1) {
    return Response.json({ error: "Parameter employeeId tidak valid" }, { status: 400 });
  }

  const report = await getEmployeeMonthReport(employeeId, month);
  if (!report) return Response.json({ error: "Pegawai tidak ditemukan" }, { status: 404 });
  return Response.json(report);
}
