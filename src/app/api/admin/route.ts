import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { reports } from "@/db/schema";
import { json, requireAdmin, route } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Tableau de bord de supervision. Aucune donnée privée de message n'est exposée. */
export const GET = route(async () => {
  await requireAdmin();
  const [profileCount] = await db.execute(sql`select count(*)::int as total from profiles`);
  const [activeCount] = await db.execute(sql`select count(*)::int as total from presence where heartbeat_at > now() - interval '5 minutes'`);
  const [messageCount] = await db.execute(sql`select count(*)::int as total from messages`);
  const [groupCount] = await db.execute(sql`select count(*)::int as total from conversations where type = 'group'`);
  const latestReports = await db
    .select({
      id: reports.id,
      reporterId: reports.reporterId,
      reportedId: reports.reportedId,
      reason: reports.reason,
      details: reports.details,
      createdAt: reports.createdAt,
    })
    .from(reports)
    .orderBy(desc(reports.createdAt))
    .limit(100);

  return json({
    stats: {
      users: Number((profileCount as { total?: number }).total ?? 0),
      activeNow: Number((activeCount as { total?: number }).total ?? 0),
      messages: Number((messageCount as { total?: number }).total ?? 0),
      groups: Number((groupCount as { total?: number }).total ?? 0),
    },
    reports: latestReports.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })),
  });
});
