import { prisma } from "./attendance-store";

export type ActivityCategory = "auth" | "leave" | "finance" | "admin";
export type ActivityActor = { type: "admin" | "employee" | "guest"; name: string };

const retentionDays = 180;

/** Aktor dari pengguna yang sedang masuk (`getCurrentUser`). */
export function actorOf(user: { name: string; admin: boolean }): ActivityActor {
  return { type: user.admin ? "admin" : "employee", name: user.name };
}

/** Alamat IP pengirim (nginx mengisi x-real-ip). */
export function requestIp(request: Request) {
  return request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null;
}

/**
 * Catat satu aktivitas. Tidak pernah melempar error, supaya kegagalan log
 * tidak menggagalkan aksi utama. Log lebih dari 180 hari dibersihkan sesekali.
 */
export async function logActivity(entry: {
  category: ActivityCategory;
  action: string;
  actor: ActivityActor;
  message: string;
  request?: Request;
}) {
  try {
    await prisma.activityLog.create({
      data: {
        category: entry.category,
        action: entry.action.slice(0, 40),
        actorType: entry.actor.type,
        actorName: (entry.actor.name || "-").slice(0, 120),
        message: entry.message.slice(0, 300),
        ip: entry.request ? requestIp(entry.request)?.slice(0, 64) ?? null : null,
      },
    });
    if (Math.random() < 0.01) {
      await prisma.activityLog.deleteMany({
        where: { createdAt: { lt: new Date(Date.now() - retentionDays * 86_400_000) } },
      });
    }
  } catch (error) {
    console.error("Activity log failed:", error);
  }
}
