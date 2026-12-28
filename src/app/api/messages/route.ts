import { notifier } from "@/lib/push";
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
import { ApiError, assertMember, json, requireProfile, route } from "@/lib/server";
import type { Kind, MessageView, MsgStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_MEDIA = 1_400_000; // ~1,4 Mo : rester léger sur connexion faible

function estMentionne(texte: string, nom: string) {
  const source = texte.toLocaleLowerCase();
  const cible = `@${nom}`.toLocaleLowerCase();
  let index = source.indexOf(cible);
  while (index !== -1) {
    const avant = index === 0 || texte[index - 1].trim() === "";
    const apres = texte[index + cible.length];
    if (avant && (!apres || apres.trim() === "" || ".,!?;:".includes(apres))) return true;
    index = source.indexOf(cible, index + cible.length);
  }
  return false;
}

/** Envoi d'un message (texte, photo, document ou message vocal). */
export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const body = await req.json().catch(() => ({}));
  const conversationId = String(body.conversationId ?? "");
  if (!conversationId) throw new ApiError(400, "Discussion manquante.");

  await assertMember(conversationId, me.id);

  const convRows = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);
  const conv = convRows[0];
  if (!conv) throw new ApiError(404, "Discussion introuvable.");

  const kind = (["text", "image", "document", "voice"] as Kind[]).includes(body.kind)
    ? (body.kind as Kind)
    : "text";
  const text = typeof body.body === "string" ? body.body.trim().slice(0, body.body.startsWith("e2e1:") ? 24000 : 4000) : "";
  const mediaUrl =
    typeof body.mediaUrl === "string" && body.mediaUrl.length <= MAX_MEDIA * 1.4
      ? body.mediaUrl
      : null;
  const mediaName =
    typeof body.mediaName === "string" ? body.mediaName.slice(0, 160) : null;
  const mediaSize =
    typeof body.mediaSize === "number" && Number.isFinite(body.mediaSize)
      ? Math.round(body.mediaSize)
      : null;
  const durationMs =
    typeof body.durationMs === "number" && Number.isFinite(body.durationMs)
      ? Math.round(body.durationMs)
      : null;
  const expiresInHours = Number(body.expiresInHours ?? 0);
  if (![0, 1, 24, 168].includes(expiresInHours)) {
    throw new ApiError(400, "Durée d’expiration non valide.");
  }
  const expiresAt = expiresInHours
    ? new Date(Date.now() + expiresInHours * 60 * 60 * 1000)
    : null;

  if (kind === "text" && !text) throw new ApiError(400, "Message vide.");
  if (kind !== "text" && !mediaUrl) {
    throw new ApiError(400, "Pièce jointe trop lourde ou absente (1,4 Mo max).");
  }

  // Discussions à deux : le serveur refuse tout contenu en clair.
  if (conv.type === "private" && [text, mediaUrl].some((v) => v && !v.startsWith("e2e1:"))) {
    throw new ApiError(400, "Message non chiffré refusé. Actualisez l'application.");
  }

  // Blocage : ni expéditeur ni destinataire bloqué.
  if (conv.type === "private") {
    const others = await db
      .select({ id: conversationMembers.profileId })
      .from(conversationMembers)
      .where(
        and(
          eq(conversationMembers.conversationId, conversationId),
          ne(conversationMembers.profileId, me.id),
        ),
      );
    const otherId = others[0]?.id;
    if (otherId) {
      const blocked = await db
        .select()
        .from(blocks)
        .where(
          sql`(${blocks.blockerId} = ${me.id} AND ${blocks.blockedId} = ${otherId})
               OR (${blocks.blockerId} = ${otherId} AND ${blocks.blockedId} = ${me.id})`,
        )
        .limit(1);
      if (blocked.length) {
        throw new ApiError(403, "Envoi impossible : blocage actif entre vous deux.");
      }
    }
  }

  const inserted = await db
    .insert(messages)
    .values({
      conversationId,
      senderId: me.id,
      kind,
      body: kind === "text" ? text : text || null,
      mediaUrl,
      mediaName,
      mediaSize,
      durationMs,
      expiresAt,
      status: "sent",
    })
    .returning();

  const row = inserted[0];
  const view: MessageView = {
    ...row,
    kind: row.kind as Kind,
    status: row.status as MsgStatus,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    pinnedAt: row.pinnedAt?.toISOString() ?? null,
  };
  // La notification est déclenchée après l'enregistrement, sans retarder
  // la réponse HTTP qui confirme l'envoi du message.
  void db
    .select({
      profileId: conversationMembers.profileId,
      muted: conversationMembers.muted,
      name: profiles.name,
    })
    .from(conversationMembers)
    .innerJoin(profiles, eq(conversationMembers.profileId, profiles.id))
    .where(and(eq(conversationMembers.conversationId, conversationId), ne(conversationMembers.profileId, me.id)))
    .then(async (destinataires) => {
      const actifs = destinataires.filter((d) => !d.muted);
      const mentions = conv.type === "group" && kind === "text"
        ? actifs.filter((d) => estMentionne(text, d.name))
        : [];
      const idsMentionnes = new Set(mentions.map((d) => d.profileId));
      const autres = actifs.filter((d) => !idsMentionnes.has(d.profileId));
      await Promise.all([
        notifier(mentions.map((d) => d.profileId), `Vous avez été mentionné dans ${conv.title || "un groupe"}`),
        notifier(autres.map((d) => d.profileId), "Nouveau message"),
      ]);
    })
    .catch((error) => console.error("[push:dispatch]", error));
  return json({ message: view });
});

/** Supprimer pour tous, modifier ou réagir. */
export const PATCH = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const b = await req.json().catch(() => ({}));
  const conversationId = String(b.conversationId ?? "");
  await assertMember(conversationId, me.id);
  const [m] = await db.select().from(messages).where(and(eq(messages.id, String(b.id ?? "")), eq(messages.conversationId, conversationId)));
  if (!m) throw new ApiError(404, "Message introuvable.");
  const mine = m.senderId === me.id;
  let set: Partial<typeof messages.$inferInsert>;
  if (b.action === "ouvrir" && !mine && m.mediaName === "vue-unique") {
    set = { kind: "text", body: "👁 Vue unique ouverte", mediaUrl: null, mediaName: null, mediaSize: null };
  } else if (b.action === "react") {
    const emoji = String(b.emoji ?? "").slice(0, 8);
    const r = JSON.parse(m.reactions || "{}");
    if (r[me.id] === emoji) delete r[me.id];
    else r[me.id] = emoji;
    set = { reactions: JSON.stringify(r) };
  } else if (b.action === "pin") {
    set = { pinnedAt: new Date() };
  } else if (b.action === "unpin") {
    set = { pinnedAt: null };
  } else if (b.action === "pollVote") {
    const [conv] = await db.select().from(conversations).where(eq(conversations.id, conversationId)).limit(1);
    if (!conv || conv.type !== "group") throw new ApiError(403, "Les sondages sont réservés aux groupes.");
    const prefix = "palabre-poll:v1:";
    if (m.kind !== "text" || !m.body?.startsWith(prefix)) throw new ApiError(400, "Ce message n’est pas un sondage.");
    if (m.expiresAt && m.expiresAt.getTime() <= Date.now()) throw new ApiError(403, "Ce sondage a expiré.");
    let poll: { question?: string; options?: string[] };
    try { poll = JSON.parse(m.body.slice(prefix.length)); } catch { throw new ApiError(400, "Sondage invalide."); }
    const optionIndex = Number(b.optionIndex);
    if (!Array.isArray(poll.options) || !Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= poll.options.length) throw new ApiError(400, "Choix non valide.");
    let votes: Record<string, number> = {};
    try { votes = JSON.parse(m.pollVotes || "{}") as Record<string, number>; } catch { votes = {}; }
    votes[me.id] = optionIndex;
    set = { pollVotes: JSON.stringify(votes) };
  } else if (b.action === "delete" && mine) {
    set = { kind: "text", body: "🚫 Message supprimé", mediaUrl: null, mediaName: null, mediaSize: null, durationMs: null, reactions: null };
  } else if (b.action === "edit" && mine && m.kind === "text" && m.body !== "🚫 Message supprimé") {
    if (Date.now() - m.createdAt.getTime() > 15 * 60_000) throw new ApiError(403, "Modification possible pendant 15 minutes seulement.");
    const text = String(b.body ?? "").slice(0, 24000);
    const [conv] = await db.select().from(conversations).where(eq(conversations.id, conversationId));
    if (!text || (conv.type === "private" && !text.startsWith("e2e1:"))) throw new ApiError(400, "Message non valide.");
    set = { body: text };
  } else {
    throw new ApiError(403, "Action non autorisée.");
  }
  const [row] = await db.update(messages).set(set).where(eq(messages.id, m.id)).returning();
  return json({ message: { ...row, createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt?.toISOString() ?? null } });
});
