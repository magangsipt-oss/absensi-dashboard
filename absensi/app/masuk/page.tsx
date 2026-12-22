import { redirect } from "next/navigation";

// Login pegawai sekarang ada di halaman awal.
export default function EmployeeLoginRedirect() {
  redirect("/");
}
