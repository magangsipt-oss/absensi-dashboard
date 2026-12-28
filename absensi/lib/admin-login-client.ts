/** Login admin lewat server. Kalau berhasil, tandai browser sebagai admin. Username kosong = admin utama. */
export async function loginAdmin(password: string, username = "admin"): Promise<string | null> {
  const response = await fetch("/api/admin/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  }).catch(() => null);
  if (!response) return "Server tidak dapat dihubungi.";
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    return data.error ?? "Login admin gagal.";
  }
  window.localStorage.setItem("admin_authenticated", "true");
  return null;
}
