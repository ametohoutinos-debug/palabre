"use client";

import {
  FileText,
  Mail,
  Image as ImageIcon,
  Mic,
  Search,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Dots, SectionLabel } from "@/components/ui";
import { listStamp } from "@/lib/format";
import type { ConversationView, PublicProfile } from "@/lib/types";

export type { ContactRow };

type ContactRow = PublicProfile & { blocked: boolean };

export function Rail({
  me,
  tab,
  setTab,
  conversations,
  activeId,
  onSelect,
  onMarkUnread,
  onOpenContact,
  onNewGroup,
  blocked,
  onUnblock,
  refreshKey,
}: {
  me: PublicProfile;
  tab: "discussions" | "contacts";
  setTab: (t: "discussions" | "contacts") => void;
  conversations: ConversationView[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onMarkUnread: (id: string) => void;
  onOpenContact: (p: PublicProfile) => void;
  onNewGroup: () => void;
  blocked: PublicProfile[];
  onUnblock: (id: string) => void;
  refreshKey: number;
}) {
  const [q, setQ] = useState("");
  const [discussionQuery, setDiscussionQuery] = useState("");
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (tab !== "contacts") return;
    const id = ++seq.current;
    setLoading(true);
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/contacts?q=${encodeURIComponent(q)}`);
        if (!res.ok || seq.current !== id) return;
        const data = await res.json();
        if (seq.current === id) setContacts(data.contacts ?? []);
      } catch {
        /* réseau faible : on garde la liste précédente */
      } finally {
        if (seq.current === id) setLoading(false);
      }
    }, 220);
    return () => window.clearTimeout(t);
  }, [q, tab, refreshKey]);

  const preview = (c: ConversationView) => {
    const m = c.lastMessage;
    if (!m) return c.type === "group" ? "Groupe créé" : "Aucun message pour l'instant";
    const sender = c.members.find((x) => x.id === m.senderId);
    const prefix =
      c.type === "group" && m.senderId !== me.id ? `${sender?.name ?? ""} · ` : "";
    if (m.kind === "image") return `${prefix}Photo`;
    if (m.kind === "document") return `${prefix}Document · ${m.mediaName ?? ""}`;
    if (m.kind === "voice") return `${prefix}Message vocal`;
    return `${prefix}${m.body ?? ""}`;
  };

  const anyTyping = (c: ConversationView) =>
    c.members.some((m) => m.typing && m.id !== me.id);

  return (
    <div className="flex h-full min-h-0 flex-col border-line bg-panel lg:border-r">
      {/* Onglets */}
      <div className="order-last flex shrink-0 items-stretch border-t border-line">
        {(["discussions", "contacts"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`relative flex-1 px-4 py-3.5 text-[13px] font-semibold capitalize transition-colors ${
              tab === t ? "text-ink" : "text-faint hover:text-muted"
            }`}
          >
            {t}
            {tab === t && (
              <span className="absolute inset-x-6 bottom-0 h-[3px] rounded-t-full bg-clay" />
            )}
          </button>
        ))}
        <button type="button" onClick={() => window.dispatchEvent(new Event("palabre:statuts"))} className="flex-1 px-4 py-3.5 text-[13px] font-semibold text-faint">Statuts</button>
        {tab === "contacts" && (
          <button
            type="button"
            onClick={onNewGroup}
            title="Nouveau groupe"
            className="flex items-center gap-1.5 border-l border-line px-4 text-[13px] font-semibold text-clay hover:bg-bg2"
          >
            <Users size={15} />
            Groupe
          </button>
        )}
      </div>

      {tab === "discussions" ? (
        <div className="scroll-slim min-h-0 flex-1 overflow-y-auto">
          <div className="sticky top-0 z-10 border-b border-line bg-panel px-4 py-3">
            <div className="flex items-center gap-2 rounded-xl border border-line bg-raised px-3">
              <Search size={15} className="text-faint" />
              <input value={discussionQuery} onChange={(e) => setDiscussionQuery(e.target.value)} placeholder="Rechercher une discussion" aria-label="Rechercher une discussion" className="min-w-0 flex-1 bg-transparent py-2.5 text-[14px] outline-none placeholder:text-faint" />
              {discussionQuery && <button type="button" onClick={() => setDiscussionQuery("")} className="text-xs text-muted">Effacer</button>}
            </div>
          </div>
          {conversations.length === 0 && !discussionQuery && (
            <div className="px-6 py-14 text-center">
              <p className="font-display text-[19px] font-semibold">
                Aucune discussion
              </p>
              <p className="mx-auto mt-2 max-w-[26ch] text-[13.5px] leading-relaxed text-muted">
                Ouvrez l'onglet Contacts pour écrire à quelqu'un par son numéro,
                ou créez un groupe.
              </p>
              <button
                type="button"
                onClick={() => setTab("contacts")}
                className="mt-5 rounded-full bg-clay px-4 py-2 text-[13px] font-semibold text-white"
              >
                Trouver un contact
              </button>
            </div>
          )}
          {conversations.filter((c) => {
            const query = discussionQuery.trim().toLocaleLowerCase("fr");
            if (!query) return true;
            const other = c.members.find((m) => m.id !== me.id) ?? c.members[0];
            const title = c.type === "group" ? (c.title ?? "Groupe") : (other?.name ?? "Discussion");
            const members = c.members.map((m) => m.name).join(" ");
            const message = c.lastMessage?.body ?? "";
            return `${title} ${members} ${message} ${c.lastMessage?.mediaName ?? ""}`.toLocaleLowerCase("fr").includes(query);
          }).map((c, i) => {
            const isActive = c.id === activeId;
            const isGroup = c.type === "group";
            const other = c.members.find((m) => m.id !== me.id) ?? c.members[0];
            const title = isGroup
              ? (c.title ?? "Groupe")
              : (other?.name ?? "Discussion");
            const online = !isGroup && !!other?.online;
            const typing = anyTyping(c);
            return (
              <div
                key={c.id}
                className={`anim-row relative flex items-stretch gap-1 border-b border-line px-2 transition-colors ${isActive ? "bg-bg2" : "hover:bg-bg2/60"}`}
                style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}
              >
                {isActive && <span className="absolute inset-y-0 left-0 w-[3px] bg-clay" />}
                <button
                  type="button"
                  onClick={() => onSelect(c.id)}
                  className="flex min-w-0 flex-1 items-start gap-3 px-2 py-3 text-left"
                >
                  <Avatar
                    name={title}
                    seed={c.id}
                    photoUrl={isGroup ? c.photoUrl : other?.photoUrl}
                    group={isGroup}
                    size={46}
                    online={online}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="truncate text-[15px] font-semibold leading-tight">{title}</span>
                      <span className="ml-auto shrink-0 font-mono text-[10px] text-faint tnum">
                        {c.lastMessage ? listStamp(c.lastMessage.createdAt) : ""}
                      </span>
                    </span>
                    <span className="mt-1.5 flex items-center gap-2">
                      {typing ? (
                        <span className="inline-flex items-center gap-1.5 text-[13px] text-clay">
                          en train d'écrire <Dots className="text-clay" />
                        </span>
                      ) : (
                        <span className="flex min-w-0 items-center gap-1.5 text-[13.5px] text-muted">
                          {c.lastMessage && c.lastMessage.kind !== "text" && (
                            <span className="shrink-0 text-faint"><PreviewIcons kind={c.lastMessage.kind} /></span>
                          )}
                          <span className="truncate">{preview(c)}</span>
                        </span>
                      )}
                      {c.unread > 0 && (
                        <span className="ml-auto inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full bg-clay px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white tnum">
                          {c.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
                {!isActive && c.unread === 0 && !!c.lastMessage && c.lastMessage.senderId !== me.id && (
                  <button
                    type="button"
                    title="Marquer comme non lu"
                    aria-label={`Marquer la discussion avec ${title} comme non lue`}
                    onClick={() => onMarkUnread(c.id)}
                    className="my-auto grid h-9 w-9 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-claysoft hover:text-clay"
                  >
                    <Mail size={17} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="scroll-slim min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <div className="flex items-center gap-2 rounded-xl border border-line bg-raised px-3">
            <Search size={15} className="text-faint" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Nom, numéro ou identifiant PALABRE"
              className="min-w-0 flex-1 bg-transparent py-2.5 text-[14px] outline-none placeholder:text-faint"
            />
            {loading && <span className="font-mono text-[11px] text-faint">…</span>}
          </div>

          <div className="mt-5">
            <SectionLabel>
              {q ? `Résultats · ${contacts.length}` : "Tous les contacts"}
            </SectionLabel>
            {contacts.map((c, i) => (
              <div
                key={c.id}
                className="anim-row flex items-center gap-3 border-b border-line py-3"
                style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
              >
                <Avatar name={c.name} photoUrl={c.photoUrl} seed={c.id} size={42} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-semibold">{c.name}</p>
                  <p className="truncate text-[12.5px] text-muted">{c.about}</p>
                </div>
                {c.blocked ? (
                  <button
                    type="button"
                    onClick={() => onUnblock(c.id)}
                    className="rounded-full border border-line2 px-3 py-1.5 text-[12px] font-semibold text-muted hover:text-ink"
                  >
                    Débloquer
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenContact(c)}
                    className="rounded-full bg-clay px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-claydeep"
                  >
                    Ajouter
                  </button>
                )}
              </div>
            ))}
            {!contacts.length && !loading && (
              <p className="py-8 text-center text-[13.5px] text-faint">
                Aucun Palabre ne correspond à « {q} ».
              </p>
            )}
          </div>

          {!!blocked.length && (
            <div className="mt-7">
              <SectionLabel>Bloqués · {blocked.length}</SectionLabel>
              {blocked.map((b) => (
                <div key={b.id} className="flex items-center gap-3 py-2.5">
                  <Avatar name={b.name} seed={b.id} size={34} />
                  <span className="flex-1 truncate text-[14px]">{b.name}</span>
                  <button
                    type="button"
                    onClick={() => onUnblock(b.id)}
                    className="text-[12.5px] font-semibold text-clay"
                  >
                    Débloquer
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PreviewIcons({ kind }: { kind: string }) {
  if (kind === "image") return <ImageIcon size={13} />;
  if (kind === "document") return <FileText size={13} />;
  if (kind === "voice") return <Mic size={13} />;
  return null;
}
