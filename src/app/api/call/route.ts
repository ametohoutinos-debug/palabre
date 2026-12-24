import { and, eq, lt, ne } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { blocks, callSignals, conversationMembers } from "@/db/schema";
import { notifier } from "@/lib/push";
import { ApiError, assertMember, json, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const { conversationId, data } = await req.json();
  await assertMember(String(conversationId), me.id);
  const texte = JSON.stringify(data);
  if (!texte || texte.length > 60_000) throw new ApiError(400, "Signal invalide.");
  const autres = await db.select().from(conversationMembers).where(and(eq(conversationMembers.conversationId, conversationId), ne(conversationMembers.profileId, me.id)));
  if (autres.length !== 1) throw new ApiError(400, "Les appels sont possibles entre deux personnes.");
  const toId = autres[0].profileId;
  const bloque = await db.select().from(blocks).where(and(eq(blocks.blockerId, toId), eq(blocks.blockedId, me.id)));
  if (bloque.length) throw new ApiError(403, "Appel impossible.");
  await db.insert(callSignals).values({ conversationId, fromId: me.id, toId, data: texte });
  if (data.type === "offer") await notifier([toId], "Appel entrant : ouvrez Palabre");
  return json({ ok: true });
});

/** Chaque signal est remis une seule fois à son destinataire. */
export const GET = route(async () => {
  const me = await requireProfile();
  await db.delete(callSignals).where(lt(callSignals.createdAt, new Date(Date.now() - 60_000)));
  const rows = await db.delete(callSignals).where(eq(callSignals.toId, me.id)).returning();
  return json({ signals: rows.sort((a, b) => a.id - b.id).map((r) => ({ conversationId: r.conversationId, data: JSON.parse(r.data) })) });
});
