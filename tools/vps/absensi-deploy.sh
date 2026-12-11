#!/usr/bin/env bash
# Dipasang di VPS: /usr/local/bin/absensi-deploy.sh (root:root, 755).
# Dipanggil GitHub Actions lewat kunci SSH yang hanya boleh menjalankan skrip ini.
# Pemakaian: absensi-deploy.sh <sha commit di branch postgres-migration>
set -euo pipefail

repo=https://github.com/magangsipt-oss/absensi-dashboard.git
branch=postgres-migration
app=/opt/absensi/app
sha="${1:-}"

[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "SHA tidak valid" >&2; exit 2; }

exec 9>/run/lock/absensi-deploy.lock
flock -n 9 || { echo "Deploy lain sedang jalan" >&2; exit 3; }

src=$(mktemp -d)
trap 'rm -rf "$src"' EXIT
git clone -q --single-branch -b "$branch" "$repo" "$src"
git -C "$src" merge-base --is-ancestor "$sha" "origin/$branch" || { echo "Commit bukan bagian dari $branch" >&2; exit 2; }
git -C "$src" checkout -q --detach "$sha"

/usr/local/bin/absensi-backup.sh

# Folder kode disamakan persis dengan repo. data/ dan .env tidak disentuh.
for dir in app lib prisma public scripts; do
  rsync -a --delete "$src/absensi/$dir/" "$app/$dir/"
done
find "$src/absensi" -maxdepth 1 -type f -exec cp {} "$app/" \;
chown -R absensi:absensi "$app"

cd "$app"
runuser -u absensi -- bash -c 'unset NODE_ENV; export HOME=/opt/absensi; npm ci --include=dev --no-audit --no-fund'
runuser -u absensi -- bash -c 'set -a; . /etc/absensi/absensi.env; set +a; export HOME=/opt/absensi; npx prisma migrate deploy'

# Simpan build lama di luar folder app (Tailwind ikut membaca folder app); kembalikan kalau build gagal.
old=/opt/absensi/next-previous
rm -rf "$old"
[ -d .next ] && mv .next "$old"
if ! runuser -u absensi -- bash -c 'set -a; . /etc/absensi/absensi.env; set +a; export HOME=/opt/absensi NODE_OPTIONS=--max-old-space-size=1536; npx next build'; then
  rm -rf .next
  [ -d "$old" ] && mv "$old" .next
  systemctl restart absensi
  echo "Build gagal, build lama dipakai lagi" >&2
  exit 1
fi

systemctl restart absensi
for _ in $(seq 1 20); do
  if curl -fsS -o /dev/null http://127.0.0.1:3000/; then
    rm -rf "$old"
    echo "Deploy $sha berhasil"
    exit 0
  fi
  sleep 3
done
echo "Aplikasi tidak menjawab setelah restart" >&2
exit 1
