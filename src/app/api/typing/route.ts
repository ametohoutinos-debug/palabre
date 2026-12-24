import { NextRequest } from "next/server";
import { db } from "@/db";
import { presence } from "@/db/schema";
import { ApiError, assertMember, json, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";

/** « En train d'écrire » : battement éphémère de 4 secondes. */
export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const body = await req.json().catch(() => ({}));
  const conversationId = String(body.conversationId ?? "");
  const typing = body.typing === true;
  if (!conversationId) throw new ApiError(400, "Discussion manquante.");
  await assertMember(conversationId, me.id);

  const now = new Date();
  await db
    .insert(presence)
    .values({
      profileId: me.id,
      heartbeatAt: now,
      typingConversationId: typing ? conversationId : null,
      typingUntil: typing ? new Date(now.getTime() + 4000) : null,
    })
    .onConflictDoUpdate({
      target: presence.profileId,
      set: {
        heartbeatAt: now,
        typingConversationId: typing ? conversationId : null,
        typingUntil: typing ? new Date(now.getTime() + 4000) : null,
      },
    });

  return json({ ok: true });
});
