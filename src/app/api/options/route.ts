import { and, eq, or } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { blocks, conversationMembers as cm, conversations, profiles } from "@/db/schema";
import { ApiError, assertMember, json, normalizePhone, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";

async function etat(conv: string, me: string) {
  await assertMember(conv, me);
  const [c] = await db.select().from(conversations).where(eq(conversations.id, conv));
  const membres = await db
    .select({ id: profiles.id, name: profiles.name, role: cm.role, muted: cm.muted })
    .from(cm)
    .innerJoin(profiles, eq(cm.profileId, profiles.id))
    .where(eq(cm.conversationId, conv));
  const moi = membres.find((m) => m.id === me);
  return { group: c.type === "group", admin: moi?.role === "admin", muted: Boolean(moi?.muted), membres };
}

export const GET = route(async (req: NextRequest) => {
  const me = await requireProfile();
  return json(await etat(new URL(req.url).searchParams.get("conversation") ?? "", me.id));
});

export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const b = await req.json().catch(() => ({}));
  const conv = String(b.conversationId ?? "");
  const e = await etat(conv, me.id);
  const ligne = (id: string) => and(eq(cm.conversationId, conv), eq(cm.profileId, id));
  if (b.action === "mute") {
    await db.update(cm).set({ muted: e.muted ? 0 : 1 }).where(ligne(me.id));
  } else {
    if (!e.group || !e.admin) throw new ApiError(403, "Réservé aux administrateurs du groupe.");
    if (b.action === "add") {
      const [p] = await db.select().from(profiles).where(eq(profiles.phone, String(normalizePhone(String(b.phone ?? "")))));
      if (!p) throw new ApiError(404, "Aucun compte avec ce numéro.");
      const bloque = await db.select().from(blocks).where(or(and(eq(blocks.blockerId, me.id), eq(blocks.blockedId, p.id)), and(eq(blocks.blockerId, p.id), eq(blocks.blockedId, me.id))));
      if (bloque.length) throw new ApiError(403, "Ajout impossible.");
      await db.insert(cm).values({ conversationId: conv, profileId: p.id, role: "member" }).onConflictDoNothing();
    } else {
      const id = String(b.id ?? "");
      if (id === me.id) throw new ApiError(400, "Action impossible sur vous-même.");
      if (b.action === "remove") await db.delete(cm).where(ligne(id));
      else if (b.action === "admin") await db.update(cm).set({ role: "admin" }).where(ligne(id));
      else throw new ApiError(400, "Action inconnue.");
    }
  }
  return json(await etat(conv, me.id));
});
