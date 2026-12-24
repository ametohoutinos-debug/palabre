import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { conversationMembers, conversations, profiles } from "@/db/schema";
import { ApiError, assertMember, json, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const id = new URL(req.url).searchParams.get("conversation") ?? "";
  await assertMember(id, me.id);
  const [conv] = await db.select().from(conversations).where(eq(conversations.id, id));
  const membres = await db
    .select({ id: profiles.id, publicKey: profiles.publicKey })
    .from(conversationMembers)
    .innerJoin(profiles, eq(conversationMembers.profileId, profiles.id))
    .where(eq(conversationMembers.conversationId, id));
  return json({ me: me.id, type: conv.type, membres });
});

export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const { publicKey } = await req.json();
  if (typeof publicKey !== "string" || publicKey.length > 200) throw new ApiError(400, "Clé invalide.");
  await db.update(profiles).set({ publicKey }).where(eq(profiles.id, me.id));
  return json({ ok: true });
});
