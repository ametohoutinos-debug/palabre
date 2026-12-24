import { NextRequest } from "next/server";
import { db } from "@/db";
import { presence } from "@/db/schema";
import { json, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Battement de cœur : alimente l'état « en ligne ». */
export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const now = new Date();
  const body = await req.json().catch(() => ({}));

  if (body.stopTyping) {
    await db
      .insert(presence)
      .values({ profileId: me.id, heartbeatAt: now })
      .onConflictDoUpdate({
        target: presence.profileId,
        set: {
          heartbeatAt: now,
          typingConversationId: null,
          typingUntil: null,
        },
      });
    return json({ ok: true, online: true });
  }

  await db
    .insert(presence)
    .values({ profileId: me.id, heartbeatAt: now })
    .onConflictDoUpdate({
      target: presence.profileId,
      set: { heartbeatAt: now },
    });

  return json({ ok: true, online: true, at: now.toISOString() });
});
