import { and, asc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import {
  blocks,
  conversationMembers,
  messages,
  presence,
  profiles,
} from "@/db/schema";
import { assertMember, json, requireProfile, route } from "@/lib/server";
import type {
  ConversationView,
  Kind,
  MemberView,
  MessageView,
  MsgStatus,
} from "@/lib/types";

type RawMember = {
  profileId: string;
  name: string;
  about: string;
  phone: string;
  photoUrl: string | null;
  presenceEnabled: boolean;
  role: "admin" | "member";
};

export const dynamic = "force-dynamic";

const ONLINE_WINDOW = 20_000;

/**
 * Point d'entrée unique du temps réel côté client :
 * liste des discussions (+ dernier message, non-lus, présence, frappe)
 * et, si `?conversation=` est fourni, le fil complet de cette discussion.
 * L'accès est systématiquement filtré par l'appartenance de l'utilisateur.
 */
export const GET = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const url = new URL(req.url);
  const activeId = url.searchParams.get("conversation");
  const nowDate = new Date();
  const memberships = await db
    .select({
      conversationId: conversationMembers.conversationId,
      lastReadAt: conversationMembers.lastReadAt,
    })
    .from(conversationMembers)
    .where(eq(conversationMembers.profileId, me.id));

  let conversations: ConversationView[] = [];

  if (memberships.length) {
    const rows = await db.execute(sql`
      SELECT c.id, c.type, c.title, c.photo_url, c.created_at,
        lm.id            AS last_id,
        lm.kind          AS last_kind,
        lm.body          AS last_body,
        lm.sender_id     AS last_sender_id,
        lm.created_at    AS last_created_at,
        lm.status        AS last_status,
        lm.media_name    AS last_media_name,
        (SELECT count(*)::int FROM messages m
           WHERE m.conversation_id = c.id
             AND m.sender_id <> ${me.id}
             AND m.created_at > cm.last_read_at
             AND (m.expires_at IS NULL OR m.expires_at > now())) AS unread,
        (SELECT json_agg(json_build_object(
            'profileId', p.id, 'name', p.name, 'about', p.about,
            'phone', p.phone, 'photoUrl', p.photo_url,
            'presenceEnabled', p.presence_enabled, 'role', m2.role) ORDER BY m2.joined_at)
           FROM conversation_members m2
           JOIN profiles p ON p.id = m2.profile_id
          WHERE m2.conversation_id = c.id) AS members
      FROM conversations c
      JOIN conversation_members cm
        ON cm.conversation_id = c.id AND cm.profile_id = ${me.id}
      LEFT JOIN LATERAL (
        SELECT m.id, m.kind, m.body, m.sender_id, m.created_at, m.status, m.media_name
        FROM messages m
        WHERE m.conversation_id = c.id
          AND (m.expires_at IS NULL OR m.expires_at > now())
        ORDER BY m.created_at DESC
        LIMIT 1
      ) lm ON true
      ORDER BY lm.created_at DESC NULLS FIRST
    `);

    // Présence : battement de cœur (< 20 s) et frappe en cours.
    const now = Date.now();
    const presenceRows = await db
      .select()
      .from(presence);
    const presenceById = new Map(presenceRows.map((p) => [p.profileId, p]));

    conversations = (rows.rows as Record<string, unknown>[]).map((r) => {
      const rawMembers = (r.members as RawMember[] | null) ?? [];
      const members: MemberView[] = rawMembers.map((m) => {
        const p = presenceById.get(m.profileId);
        return {
          id: m.profileId,
          name: m.name,
          about: m.about,
          phone: m.phone,
          photoUrl: m.photoUrl,
          role: m.role,
          online: m.presenceEnabled && !!p && now - new Date(p.heartbeatAt).getTime() < ONLINE_WINDOW,
          typing:
            m.presenceEnabled && !!p &&
            !!p.typingUntil &&
            new Date(p.typingUntil).getTime() > now &&
            p.typingConversationId === r.id,
        };
      });
      return {
        id: r.id as string,
        type: r.type as "private" | "group",
        title: r.title as string | null,
        photoUrl: r.photo_url as string | null,
        members,
        lastMessage: r.last_id
          ? {
              id: r.last_id as string,
              kind: r.last_kind as MessageView["kind"],
              body: r.last_body as string | null,
              senderId: r.last_sender_id as string,
              createdAt: new Date(r.last_created_at as string).toISOString(),
              status: r.last_status as MessageView["status"],
              mediaName: r.last_media_name as string | null,
            }
          : null,
        unread: Number(r.unread ?? 0),
        updatedAt: r.last_created_at
          ? new Date(r.last_created_at as string).toISOString()
          : (r.created_at as string),
      } satisfies ConversationView;
    });
  }

  let messagesView: MessageView[] = [];
  if (activeId) {
    // Refus explicite si l'utilisateur n'est pas membre.
    await assertMember(activeId, me.id);

    const rowsMsgs = await db
      .select()
      .from(messages)
      .where(and(eq(messages.conversationId, activeId), or(isNull(messages.expiresAt), gt(messages.expiresAt, nowDate))))
      .orderBy(asc(messages.createdAt))
      .limit(400);
    // Les accusés de lecture sont calculés par destinataire, pas stockés
    // sur le message : dans un groupe, un seul lecteur ne valide pas les autres.
    const receiptMembers = await db
      .select({
        profileId: conversationMembers.profileId,
        lastReadAt: conversationMembers.lastReadAt,
        joinedAt: conversationMembers.joinedAt,
        readReceiptsEnabled: profiles.readReceiptsEnabled,
      })
      .from(conversationMembers)
      .innerJoin(profiles, eq(conversationMembers.profileId, profiles.id))
      .where(eq(conversationMembers.conversationId, activeId));
    const recipients = receiptMembers.filter(
      (member) => member.profileId !== me.id && member.readReceiptsEnabled,
    );

    messagesView = rowsMsgs.map((m) => {
      const eligible = recipients.filter((member) => member.joinedAt <= m.createdAt);
      const readByAll =
        m.senderId === me.id &&
        eligible.length > 0 &&
        eligible.every((member) => member.lastReadAt >= m.createdAt);
      return {
        ...m,
        kind: m.kind as Kind,
        status: (m.senderId === me.id ? (readByAll ? "read" : "sent") : m.status) as MsgStatus,
        createdAt: m.createdAt.toISOString(),
        expiresAt: m.expiresAt?.toISOString() ?? null,
        pinnedAt: m.pinnedAt?.toISOString() ?? null,
      };
    });

    // N'écrire l'accusé de lecture que si un nouveau message entrant
    // est arrivé depuis la dernière lecture.
    const myReceipt = receiptMembers.find((member) => member.profileId === me.id);
    const hasUnreadIncoming = rowsMsgs.some(
      (message) =>
        message.senderId !== me.id &&
        (!myReceipt?.lastReadAt || message.createdAt > myReceipt.lastReadAt),
    );
    if (hasUnreadIncoming) {
      await db
        .update(conversationMembers)
        .set({ lastReadAt: new Date() })
        .where(
          and(
            eq(conversationMembers.conversationId, activeId),
            eq(conversationMembers.profileId, me.id),
          ),
        );
    }

    const active = conversations.find((c) => c.id === activeId);
    if (active) active.unread = 0;
  }

  const blockedRows = await db
    .select({
      id: profiles.id,
      name: profiles.name,
      about: profiles.about,
      phone: profiles.phone,
      photoUrl: profiles.photoUrl,
    })
    .from(blocks)
    .innerJoin(profiles, eq(blocks.blockedId, profiles.id))
    .where(eq(blocks.blockerId, me.id));

  return json({
    me,
    conversations,
    messages: messagesView,
    blocked: blockedRows,
  });
});
