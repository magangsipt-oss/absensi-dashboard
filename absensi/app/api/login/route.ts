import { NextResponse } from "next/server";
import { AuthConfigurationError } from "../../../lib/auth";
import { loginAdmin } from "../../../lib/admin-login";
import { isAdminUsername } from "../../../lib/admin-session";
import { assertProductionDatabaseTarget } from "../../../lib/database-safety";
import { loginEmployee } from "../../../lib/employee-login";

/** Login dari halaman awal. ID milik akun admin → login admin, selain itu → login pegawai. */
export async function POST(request: Request) {
  try {
    await assertProductionDatabaseTarget();
    const { username, password } = await request.json().catch(() => ({}));
    if (await isAdminUsername(username)) return await loginAdmin(request, username, password);
    return await loginEmployee(username, password, request);
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    throw error;
  }
}
