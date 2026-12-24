import { and, eq, ne, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import {
  blocks,
  conversationMembers,
  conversations,
  messages,
  profiles,
} from "@/db/schema";
import { ApiError, json, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";

async function findPrivate(a: string, b: string): Promise<string | null> {
  const rows = await db.execute(sql`
    SELECT c.id FROM conversations c
    JOIN conversation_members x ON x.conversation_id = c.id AND x.profile_id = ${a}
    JOIN conversation_members y ON y.conversation_id = c.id AND y.profile_id = ${b}
    WHERE c.type = 'private'
      AND (SELECT count(*) FROM conversation_members z WHERE z.conversation_id = c.id) = 2
    LIMIT 1
  `);
  return (rows.rows[0]?.id as string | undefined) ?? null;
}

async function isBlocked(a: string, b: string) {
  const rows = await db
    .select()
    .from(blocks)
    .where(
      sql`(${blocks.blockerId} = ${a} AND ${blocks.blockedId} = ${b})
           OR (${blocks.blockerId} = ${b} AND ${blocks.blockedId} = ${a})`,
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * Création de discussion : privée (par numéro) ou groupe (avec administrateur).
 * Renvoie l'identifiant pour ouverture immédiate côté client.
 */
export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const body = await req.json().catch(() => ({}));
  const type = body.type === "group" ? "group" : "private";

  if (type === "private") {
    const phone = String(body.phone ?? "").replace(/\D/g, "");
    const target = await db
      .select()
      .from(profiles)
      .where(eq(profiles.phone, phone))
      .limit(1);
    if (!target.length) {
      throw new ApiError(404, "Aucun Palabre ne correspond à ce numéro.");
    }
    const other = target[0];
    if (other.id === me.id) {
      throw new ApiError(400, "Vous ne pouvez pas discuter avec vous-même.");
    }
    if (await isBlocked(me.id, other.id)) {
      throw new ApiError(403, "Contact bloqué : débloquez-le pour discuter.");
    }

    const existing = await findPrivate(me.id, other.id);
    if (existing) return json({ id: existing, created: false });

    const inserted = await db
      .insert(conversations)
      .values({ type: "private", createdBy: me.id })
      .returning();
    const id = inserted[0].id;
    await db.insert(conversationMembers).values([
      { conversationId: id, profileId: me.id, role: "admin" },
      { conversationId: id, profileId: other.id, role: "member" },
    ]);
    return json({ id, created: true });
  }

  const title = String(body.title ?? "").trim();
  if (title.length < 2 || title.length > 40) {
    throw new ApiError(400, "Le nom du groupe doit faire 2 à 40 caractères.");
  }
  const memberIds: string[] = Array.from(
    new Set([me.id, ...(Array.isArray(body.memberIds) ? body.memberIds : [])]),
  ).slice(0, 50);
  if (memberIds.length < 2) {
    throw new ApiError(400, "Sélectionnez au moins un autre membre.");
  }
  for (const id of memberIds) {
    if (await isBlocked(me.id, id)) {
      throw new ApiError(403, "Un membre sélectionné fait l'objet d'un blocage.");
    }
  }

  const inserted = await db
    .insert(conversations)
    .values({ type: "group", title, createdBy: me.id })
    .returning();
  const id = inserted[0].id;
  await db.insert(conversationMembers).values(
    memberIds.map((profileId) => ({
      conversationId: id,
      profileId,
      role: profileId === me.id ? "admin" : "member",
    })),
  );
  await db.insert(messages).values({
    conversationId: id,
    senderId: me.id,
    kind: "text",
    body: `Groupe « ${title} » créé.`,
    status: "read",
  });

  return json({ id, created: true });
});
