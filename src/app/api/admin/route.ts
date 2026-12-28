import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { reports } from "@/db/schema";
import { json, requireAdmin, route } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Tableau de bord de supervision sans exposition du contenu des messages. */
export const GET = route(async () => {
  await requireAdmin();
  const profileCount = await db.execute(sql`select count(*)::int as total from profiles`);
  const activeCount = await db.execute(sql`select count(*)::int as total from presence where heartbeat_at > now() - interval '5 minutes'`);
  const messageCount = await db.execute(sql`select count(*)::int as total from messages`);
  const groupCount = await db.execute(sql`select count(*)::int as total from conversations where type = 'group'`);
  const latestReports = await db.select({
    id: reports.id, reporterId: reports.reporterId, reportedId: reports.reportedId,
    reason: reports.reason, details: reports.details, createdAt: reports.createdAt,
  }).from(reports).orderBy(desc(reports.createdAt)).limit(100);
  const total = (result: { rows: unknown[] }) => Number((result.rows[0] as { total?: number } | undefined)?.total ?? 0);
  return json({
    stats: { users: total(profileCount), activeNow: total(activeCount), messages: total(messageCount), groups: total(groupCount) },
    reports: latestReports.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })),
  });
});