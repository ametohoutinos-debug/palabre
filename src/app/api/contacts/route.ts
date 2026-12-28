import { and, asc, eq, ilike, ne, or, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { blocks, conversationMembers, conversations, profiles } from "@/db/schema";
import { ApiError, json, normalizePhone, requireProfile, route } from "@/lib/server";
import type { PublicProfile } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Recherche de contacts par nom ou numéro (index de nom en base). */
export const GET = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  const safe = q.replace(/[%_\\]/g, " ").slice(0, 40);

  const rows = safe
    ? await db
        .select({
          id: profiles.id,
          name: profiles.name,
          about: profiles.about,
          phone: profiles.phone,
          photoUrl: profiles.photoUrl,
          blocked: blocks.blockedId,
        })
        .from(profiles)
        .leftJoin(
          blocks,
          and(eq(blocks.blockerId, me.id), eq(blocks.blockedId, profiles.id)),
        )
        .where(
          and(
            ne(profiles.id, me.id),
            or(
              ilike(profiles.name, `%${safe}%`),
              ilike(profiles.phone, `%${safe.replace(/\s/g, "")}%`),
            ),
          ),
        )
        .orderBy(asc(profiles.name))
        .limit(30)
    : await db
        .select({
          id: profiles.id,
          name: profiles.name,
          about: profiles.about,
          phone: profiles.phone,
          photoUrl: profiles.photoUrl,
          blocked: blocks.blockedId,
        })
        .from(profiles)
        .leftJoin(
          blocks,
          and(eq(blocks.blockerId, me.id), eq(blocks.blockedId, profiles.id)),
        )
        .where(ne(profiles.id, me.id))
        .orderBy(asc(profiles.name))
        .limit(40);

  const connus = await db.execute(sql`
    SELECT DISTINCT y.profile_id AS id FROM conversation_members x
    JOIN conversation_members y ON y.conversation_id = x.conversation_id
    WHERE x.profile_id = ${me.id}
  `);
  const ids = new Set(connus.rows.map((r) => r.id));
  const numero = normalizePhone(q);
  const visibles = rows.filter((r) => ids.has(r.id) || r.phone === numero);
  if (numero && !visibles.some((r) => r.phone === numero)) {
    const [p] = await db.select().from(profiles).where(eq(profiles.phone, numero)).limit(1);
    if (p && p.id !== me.id) visibles.push({ id: p.id, name: p.name, about: p.about, phone: p.phone, photoUrl: p.photoUrl, blocked: null });
  }

  const list: (PublicProfile & { blocked: boolean })[] = visibles.map((r) => ({
    id: r.id,
    name: r.name,
    about: r.about,
    phone: r.phone,
    photoUrl: r.photoUrl,
    blocked: !!r.blocked,
  }));

  return json({ contacts: list, query: q });
});

/** Ajoute un contact en ouvrant une discussion privée (sans table supplémentaire). */
export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const body = await req.json().catch(() => ({}));
  const profileId = String(body.profileId ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(profileId)) {
    throw new ApiError(400, "Contact invalide.");
  }
  if (profileId === me.id) throw new ApiError(400, "Vous ne pouvez pas vous ajouter vous-même.");

  const [target] = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.id, profileId)).limit(1);
  if (!target) throw new ApiError(404, "Ce contact n'existe plus.");

  const blocked = await db.select().from(blocks).where(
    sql`(${blocks.blockerId} = ${me.id} AND ${blocks.blockedId} = ${profileId})
      OR (${blocks.blockerId} = ${profileId} AND ${blocks.blockedId} = ${me.id})`,
  ).limit(1);
  if (blocked.length) throw new ApiError(403, "Impossible d'ajouter ce contact : un blocage est actif.");

  const existing = await db.execute(sql`
    SELECT c.id FROM conversations c
    JOIN conversation_members x ON x.conversation_id = c.id AND x.profile_id = ${me.id}
    JOIN conversation_members y ON y.conversation_id = c.id AND y.profile_id = ${profileId}
    WHERE c.type = 'private'
      AND (SELECT count(*) FROM conversation_members z WHERE z.conversation_id = c.id) = 2
    LIMIT 1
  `);
  const existingId = existing.rows[0]?.id as string | undefined;
  if (existingId) return json({ id: existingId, created: false });

  const id = await db.transaction(async (tx) => {
    const [conversation] = await tx.insert(conversations).values({
      type: "private",
      createdBy: me.id,
    }).returning({ id: conversations.id });
    await tx.insert(conversationMembers).values([
      { conversationId: conversation.id, profileId: me.id, role: "admin" },
      { conversationId: conversation.id, profileId, role: "member" },
    ]);
    return conversation.id;
  });

  return json({ id, created: true }, 201);
});
