import { createHash, randomBytes } from "crypto";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { blocks, conversationMembers as cm, conversations, groupInvites } from "@/db/schema";
import { ApiError, assertMember, json, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function groupForInvite(token: string) {
  if (!/^[a-f0-9]{64}$/i.test(token)) throw new ApiError(404, "Lien d’invitation invalide.");
  const [invite] = await db.select().from(groupInvites).where(eq(groupInvites.tokenHash, hashToken(token))).limit(1);
  if (!invite || invite.revokedAt || invite.expiresAt.getTime() <= Date.now() || invite.uses >= invite.maxUses) {
    throw new ApiError(410, "Ce lien d’invitation a expiré ou a été révoqué.");
  }
  const [group] = await db.select().from(conversations).where(eq(conversations.id, invite.conversationId)).limit(1);
  if (!group || group.type !== "group") throw new ApiError(404, "Groupe introuvable.");
  return { invite, group };
}

export const GET = route(async (req: NextRequest) => {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const { invite, group } = await groupForInvite(token);
  const members = await db.select({ id: cm.profileId }).from(cm).where(eq(cm.conversationId, group.id));
  return json({ title: group.title ?? "Groupe Palabre", members: members.length, expiresAt: invite.expiresAt.toISOString(), remainingUses: invite.maxUses - invite.uses });
});

export const POST = route(async (req: NextRequest) => {
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const me = await requireProfile();

  if (action === "create" || action === "revoke") {
    const conversationId = String(body.conversationId ?? "");
    const membership = await assertMember(conversationId, me.id);
    const [group] = await db.select().from(conversations).where(eq(conversations.id, conversationId)).limit(1);
    if (!group || group.type !== "group") throw new ApiError(404, "Groupe introuvable.");
    if (membership.role !== "admin") throw new ApiError(403, "Seuls les administrateurs peuvent gérer les invitations.");

    await db.update(groupInvites).set({ revokedAt: new Date() }).where(and(eq(groupInvites.conversationId, conversationId), isNull(groupInvites.revokedAt)));
    if (action === "revoke") return json({ revoked: true });

    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await db.insert(groupInvites).values({ conversationId, tokenHash: hashToken(token), createdBy: me.id, expiresAt, maxUses: 100, uses: 0 });
    return json({ url: new URL(`/invite/${token}`, req.url).toString(), expiresAt: expiresAt.toISOString(), maxUses: 100 });
  }

  if (action !== "join") throw new ApiError(400, "Action inconnue.");
  const token = String(body.token ?? "");
  if (!/^[a-f0-9]{64}$/i.test(token)) throw new ApiError(404, "Lien d’invitation invalide.");
  const tokenHash = hashToken(token);

  const result = await db.transaction(async (tx) => {
    const [invite] = await tx.select().from(groupInvites).where(eq(groupInvites.tokenHash, tokenHash)).for("update").limit(1);
    if (!invite || invite.revokedAt || invite.expiresAt.getTime() <= Date.now() || invite.uses >= invite.maxUses) {
      throw new ApiError(410, "Ce lien d’invitation a expiré ou a été révoqué.");
    }
    const [group] = await tx.select().from(conversations).where(eq(conversations.id, invite.conversationId)).limit(1);
    if (!group || group.type !== "group") throw new ApiError(404, "Groupe introuvable.");

    const [existing] = await tx.select().from(cm).where(and(eq(cm.conversationId, group.id), eq(cm.profileId, me.id))).limit(1);
    if (existing) return { id: group.id, title: group.title ?? "Groupe", alreadyMember: true };

    const blocked = await tx.select({ id: blocks.blockerId }).from(blocks).innerJoin(cm, or(
      and(eq(blocks.blockerId, me.id), eq(blocks.blockedId, cm.profileId)),
      and(eq(blocks.blockedId, me.id), eq(blocks.blockerId, cm.profileId)),
    )).where(eq(cm.conversationId, group.id)).limit(1);
    if (blocked.length) throw new ApiError(403, "Vous ne pouvez pas rejoindre ce groupe en raison d’un blocage.");

    await tx.insert(cm).values({ conversationId: group.id, profileId: me.id, role: "member" }).onConflictDoNothing();
    await tx.update(groupInvites).set({ uses: sql`${groupInvites.uses} + 1` }).where(eq(groupInvites.id, invite.id));
    return { id: group.id, title: group.title ?? "Groupe", alreadyMember: false };
  });

  return json(result);
});
