"use client";
import { useState } from "react";
import { fetchChiffre } from "@/lib/e2e";
import type { ConversationView, MessageView } from "@/lib/types";

const SUPPRIME = "🚫 Message supprimé";
const btn = "block w-full rounded-xl px-4 py-3 text-left text-[15px] hover:bg-bg2";

export function Actions({ m, me, notify }: { m: MessageView; me: string; notify: (s: string) => void }) {
  const [open, setOpen] = useState(false);
  const [cibles, setCibles] = useState<ConversationView[] | null>(null);
  const mine = m.senderId === me;
  const efface = m.body === SUPPRIME;
  let reactions: Record<string, string> = {};
  try { reactions = JSON.parse(m.reactions || "{}"); } catch {}
  const fermer = () => { setOpen(false); setCibles(null); };

  async function envoyer(method: string, data: object, ok?: string) {
    fermer();
    try {
      const res = await fetchChiffre("/api/messages", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (!res.ok) notify((await res.json()).error ?? "Action impossible");
      else if (ok) notify(ok);
    } catch {
      notify("Pas de connexion");
    }
  }
  const agir = (action: string, extra: object = {}, ok?: string) => envoyer("PATCH", { conversationId: m.conversationId, id: m.id, action, ...extra }, ok);

  async function transferer() {
    const res = await fetchChiffre("/api/sync", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return notify("Pas de connexion");
    setCibles((await res.json()).conversations);
  }

  if (efface) return null;
  return (
    <div className="flex items-center gap-1">
      {Object.values(reactions).length > 0 && <span className="rounded-full border border-line bg-bubble px-2 text-[13px]">{m.body?.startsWith("📊") ? [...new Set(Object.values(reactions))].map((r) => `${r} ${Object.values(reactions).filter((x) => x === r).length}`).join("  ") : Object.values(reactions).join("")}</span>}
      <button type="button" aria-label="Actions du message" className="px-2 text-lg text-faint" onClick={() => setOpen(true)}>⋯</button>
      {open && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={fermer}>
          <div className="max-h-[80vh] w-full max-w-sm overflow-y-auto rounded-3xl bg-raised p-3 text-ink" onClick={(e) => e.stopPropagation()}>
            {cibles ? (
              <>
                <p className="px-4 py-2 font-bold">Transférer à…</p>
                {cibles.map((c) => {
                  const nom = c.title || c.members.find((x) => x.id !== me)?.name || "Discussion";
                  return (
                    <button key={c.id} className={btn} onClick={() => envoyer("POST", { conversationId: c.id, kind: m.kind, body: m.body, mediaUrl: m.mediaUrl, mediaName: m.mediaName, mediaSize: m.mediaSize, durationMs: m.durationMs }, "Message transféré")}>{nom}</button>
                  );
                })}
              </>
            ) : (
              <>
                <div className="flex justify-around pb-2 text-2xl">
                  {(m.body?.startsWith("📊") ? ["1️⃣", "2️⃣", "3️⃣", "4️⃣"].slice(0, m.body.split("\n").length - 1) : ["👍", "❤️", "😂", "😮", "😢", "🙏"]).map((r) => (
                    <button key={r} onClick={() => agir("react", { emoji: r })}>{r}</button>
                  ))}
                </div>
                {m.kind === "text" && <button className={btn} onClick={() => { fermer(); window.dispatchEvent(new CustomEvent("palabre:reply", { detail: m.body })); }}>Répondre</button>}
                {m.kind === "text" && <button className={btn} onClick={() => { fermer(); void navigator.clipboard.writeText(m.body ?? "").then(() => notify("Message copié")); }}>Copier</button>}
                {m.mediaName !== "vue-unique" && <button className={btn} onClick={() => void transferer()}>Transférer</button>}
                <button className={btn} onClick={() => void agir(m.pinnedAt ? "unpin" : "pin", {}, m.pinnedAt ? "Message désépinglé" : "Message épinglé")}>{m.pinnedAt ? "Désépingler le message" : "Épingler le message"}</button>
                {m.kind === "text" && <button className={btn} onClick={() => {
                  const l = JSON.parse(localStorage.getItem("palabre-favoris") ?? "[]").filter((f: { id: string }) => f.id !== m.id);
                  localStorage.setItem("palabre-favoris", JSON.stringify([{ id: m.id, conv: m.conversationId, body: m.body }, ...l].slice(0, 100)));
                  fermer();
                  notify("Ajouté aux favoris");
                }}>Ajouter aux favoris</button>}
                {mine && m.kind === "text" && <button className={btn} onClick={() => { const t = window.prompt("Modifier le message", (m.body ?? "").replace(/ ✏️$/, ""))?.trim(); if (t) void agir("edit", { body: `${t} ✏️` }); }}>Modifier</button>}
                {mine && <button className={`${btn} text-red-500`} onClick={() => { if (window.confirm("Supprimer pour tout le monde ?")) void agir("delete"); }}>Supprimer pour tous</button>}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
