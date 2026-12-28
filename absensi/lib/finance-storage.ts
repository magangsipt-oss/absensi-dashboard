import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/** Folder file nota. Di VPS diatur lewat UPLOAD_DIR (di luar folder aplikasi). */
function uploadRoot() {
  return path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), "data", "uploads"));
}

export const maxReceiptBytes = 10 * 1024 * 1024;

const extensionByMime: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/pdf": "pdf",
};

export function isAllowedReceiptType(mimeType: string) {
  return mimeType in extensionByMime;
}

function resolveKey(storageKey: string) {
  const root = uploadRoot();
  const fullPath = path.resolve(root, storageKey);
  if (!fullPath.startsWith(root + path.sep)) throw new Error("Lokasi file tidak valid.");
  return fullPath;
}

export async function saveReceiptFile(data: Buffer, mimeType: string) {
  const now = new Date();
  const storageKey = [
    "receipts",
    String(now.getUTCFullYear()),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    `${randomUUID()}.${extensionByMime[mimeType]}`,
  ].join("/");
  const fullPath = resolveKey(storageKey);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, data, { flag: "wx" });
  return storageKey;
}

export function readReceiptFile(storageKey: string) {
  return readFile(resolveKey(storageKey));
}

export async function deleteReceiptFile(storageKey: string) {
  await unlink(resolveKey(storageKey)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}
