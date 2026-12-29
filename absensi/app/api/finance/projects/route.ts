import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/attendance-store";
import { cleanText, withFinanceUser } from "../../../../lib/finance";
import { actorOf, logActivity } from "../../../../lib/activity-log";

async function listProjects() {
  const [projects, totals] = await Promise.all([
    prisma.financeProject.findMany({ orderBy: { name: "asc" } }),
    prisma.financeExpense.groupBy({ by: ["projectId"], _sum: { amount: true }, _count: { _all: true } }),
  ]);
  const totalByProject = new Map(totals.map((row) => [row.projectId, row]));
  return projects.map((project) => ({
    id: project.id,
    name: project.name,
    description: project.description,
    total: totalByProject.get(project.id)?._sum.amount ?? 0,
    count: totalByProject.get(project.id)?._count._all ?? 0,
  }));
}

export async function GET() {
  return withFinanceUser(async () => NextResponse.json({ projects: await listProjects() }));
}

export async function POST(request: Request) {
  return withFinanceUser(async (user) => {
    const payload = await request.json().catch(() => ({}));
    const name = cleanText(payload.name, 80);
    if (!name) return NextResponse.json({ error: "Nama project wajib diisi." }, { status: 400 });

    const existing = await prisma.financeProject.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
      select: { id: true },
    });
    if (existing) return NextResponse.json({ error: `Project "${name}" sudah ada.` }, { status: 409 });

    const project = await prisma.financeProject.create({
      data: { name, description: cleanText(payload.description, 300) },
    });
    await logActivity({ category: "finance", action: "project_created", actor: actorOf(user), message: `membuat project keuangan "${name}"`, request });
    return NextResponse.json({ project, projects: await listProjects() });
  });
}
