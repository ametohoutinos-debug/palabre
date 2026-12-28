import { and, desc, eq, gt, isNull, ne, or, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { conversationMembers, messages } from "@/db/schema";
import { ApiError, assertMember, json, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Marquer une discussion comme lue ou la replacer dans les non-lus. */
export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const body = await req.json().catch(() => ({}));
  const conversationId = String(body.conversationId ?? "");
  if (!conversationId) throw new ApiError(400, "Discussion manquante.");
  await assertMember(conversationId, me.id);

  if (body.action === "unread") {
    const [lastIncoming] = await db
      .select({ createdAt: messages.createdAt })
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, conversationId),
          ne(messages.senderId, me.id),
          or(isNull(messages.expiresAt), gt(messages.expiresAt, new Date())),
        ),
      )
      .orderBy(desc(messages.createdAt))
      .limit(1);

    if (!lastIncoming) throw new ApiError(400, "Aucun message reçu à marquer comme non lu.");

    await db
      .update(conversationMembers)
      .set({ lastReadAt: new Date(lastIncoming.createdAt.getTime() - 1) })
      .where(
        and(
          eq(conversationMembers.conversationId, conversationId),
          eq(conversationMembers.profileId, me.id),
        ),
      );
    return json({ ok: true, unread: true });
  }

  await db
    .update(messages)
    .set({ status: "read" })
    .where(
      and(
        eq(messages.conversationId, conversationId),
        ne(messages.senderId, me.id),
        ne(messages.status, "read"),
      ),
    );
  await db
    .update(conversationMembers)
    .set({ lastReadAt: new Date() })
    .where(
      and(
        eq(conversationMembers.conversationId, conversationId),
        eq(conversationMembers.profileId, me.id),
      ),
    );

  return json({ ok: true, readAt: new Date().toISOString() });
});
