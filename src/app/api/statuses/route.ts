import { and, desc, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { profiles, statuses } from "@/db/schema";
import { ApiError, json, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";
const depuis = () => new Date(Date.now() - 24 * 3600_000);

/** Visibles : les miens et ceux des contacts avec qui j'ai une discussion à deux, sans blocage. */
export const GET = route(async () => {
  const me = await requireProfile();
  await db.delete(statuses).where(lt(statuses.createdAt, depuis()));
  const res = await db.execute(sql`
    SELECT b.profile_id AS id FROM conversation_members a
    JOIN conversations c ON c.id = a.conversation_id AND c.type = 'private'
    JOIN conversation_members b ON b.conversation_id = c.id AND b.profile_id <> a.profile_id
    WHERE a.profile_id = ${me.id}
      AND NOT EXISTS (SELECT 1 FROM blocks k WHERE (k.blocker_id = a.profile_id AND k.blocked_id = b.profile_id)
        OR (k.blocker_id = b.profile_id AND k.blocked_id = a.profile_id))`);
  const ids = [me.id, ...res.rows.map((r) => String(r.id))];
  const list = await db
    .select({ id: statuses.id, profileId: statuses.profileId, name: profiles.name, text: statuses.text, image: statuses.image, reactions: statuses.reactions, createdAt: statuses.createdAt })
    .from(statuses)
    .innerJoin(profiles, eq(statuses.profileId, profiles.id))
    .where(and(inArray(statuses.profileId, ids), gt(statuses.createdAt, depuis())))
    .orderBy(desc(statuses.createdAt))
    .limit(60);
  return json({ statuses: list });
});

export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const b = await req.json().catch(() => ({}));
  const text = String(b.text ?? "").trim().slice(0, 500);
  const image = typeof b.image === "string" && ((b.image.startsWith("data:image/") && b.image.length < 700_000) || (b.image.startsWith("data:video/") && b.image.length < 1_400_000)) ? b.image : null;
  if (!text && !image) throw new ApiError(400, "Statut vide.");
  await db.insert(statuses).values({ profileId: me.id, text, image });
  return json({ ok: true });
});

export const PATCH = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const b = await req.json().catch(() => ({}));
  const id = String(b.id ?? "");
  const emoji = String(b.emoji ?? "").slice(0, 8);
  if (!id || !["❤️", "👍", "😂", "🔥", "👏"].includes(emoji)) throw new ApiError(400, "Réaction non valide.");
  const [status] = await db.select().from(statuses).where(eq(statuses.id, id)).limit(1);
  if (!status) throw new ApiError(404, "Statut introuvable.");
  const visible = await db.execute(sql`SELECT 1 FROM conversation_members a JOIN conversations c ON c.id = a.conversation_id AND c.type = 'private' JOIN conversation_members b ON b.conversation_id = c.id WHERE a.profile_id = ${me.id} AND b.profile_id = ${status.profileId} AND NOT EXISTS (SELECT 1 FROM blocks k WHERE (k.blocker_id = a.profile_id AND k.blocked_id = b.profile_id) OR (k.blocker_id = b.profile_id AND k.blocked_id = a.profile_id)) LIMIT 1`);
  if (status.profileId !== me.id && !visible.rows.length) throw new ApiError(403, "Vous ne pouvez pas réagir à ce statut.");
  const reactions = (() => { try { return JSON.parse(status.reactions || "{}") as Record<string, string>; } catch { return {}; } })();
  if (reactions[me.id] === emoji) delete reactions[me.id]; else reactions[me.id] = emoji;
  const [updated] = await db.update(statuses).set({ reactions: JSON.stringify(reactions) }).where(eq(statuses.id, id)).returning({ reactions: statuses.reactions });
  return json({ reactions: updated.reactions });
});

export const DELETE = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const id = new URL(req.url).searchParams.get("id") ?? "";
  await db.delete(statuses).where(and(eq(statuses.id, id), eq(statuses.profileId, me.id)));
  return json({ ok: true });
});
