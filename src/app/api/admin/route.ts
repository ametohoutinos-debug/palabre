import { desc, eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { profiles, reports } from "@/db/schema";
import { ApiError, json, requireAdmin, route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  await requireAdmin();
  const [profileCount, activeCount, messageCount, groupCount] = await Promise.all([
    db.execute(sql`select count(*)::int as total from profiles`),
    db.execute(sql`select count(*)::int as total from presence where heartbeat_at > now() - interval '5 minutes'`),
    db.execute(sql`select count(*)::int as total from messages`),
    db.execute(sql`select count(*)::int as total from conversations where type = 'group'`),
  ]);
  const [latestReports, latestUsers] = await Promise.all([
    db.select({ id: reports.id, reporterId: reports.reporterId, reportedId: reports.reportedId, reason: reports.reason, details: reports.details, status: reports.status, createdAt: reports.createdAt }).from(reports).orderBy(desc(reports.createdAt)).limit(100),
    db.select({ id: profiles.id, name: profiles.name, phone: profiles.phone, suspendedAt: profiles.suspendedAt }).from(profiles).orderBy(desc(profiles.createdAt)).limit(100),
  ]);
  const total = (result: { rows: unknown[] }) => Number((result.rows[0] as { total?: number } | undefined)?.total ?? 0);
  return json({
    stats: { users: total(profileCount), activeNow: total(activeCount), messages: total(messageCount), groups: total(groupCount) },
    reports: latestReports.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    users: latestUsers.map((u) => ({ ...u, suspendedAt: u.suspendedAt?.toISOString() ?? null })),
  });
});

export const POST = route(async (req: NextRequest) => {
  const admin = await requireAdmin();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  if (action === "suspend-user" || action === "reactivate-user") {
    const profileId = String(body.profileId ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(profileId)) throw new ApiError(400, "Identifiant utilisateur invalide.");
    if (profileId === admin.id) throw new ApiError(400, "Vous ne pouvez pas suspendre votre propre compte.");
    const result = await db.update(profiles).set({ suspendedAt: action === "suspend-user" ? new Date() : null }).where(eq(profiles.id, profileId)).returning({ id: profiles.id });
    if (!result.length) throw new ApiError(404, "Compte introuvable.");
    return json({ ok: true, message: action === "suspend-user" ? "Compte suspendu." : "Compte réactivé." });
  }
  if (action === "resolve-report") {
    const reportId = String(body.reportId ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i.test(reportId)) throw new ApiError(400, "Identifiant de signalement invalide.");
    const result = await db.update(reports).set({ status: "resolved", reviewedAt: new Date(), reviewedBy: admin.id }).where(eq(reports.id, reportId)).returning({ id: reports.id });
    if (!result.length) throw new ApiError(404, "Signalement introuvable.");
    return json({ ok: true, message: "Signalement marqué comme traité." });
  }
  throw new ApiError(400, "Action d’administration inconnue.");
});
