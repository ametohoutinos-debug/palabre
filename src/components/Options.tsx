"use client";
import { useEffect, useState } from "react";
import { fetchChiffre } from "@/lib/e2e";
import type { ConversationView } from "@/lib/types";

export type Prefs = { pin: string[]; arch: string[]; fond: string; voirArch: boolean };
const vide: Prefs = { pin: [], arch: [], fond: "transparent", voirArch: false };

export function usePrefs() {
  const [p, setP] = useState<Prefs>(vide);
  useEffect(() => {
    try { setP({ ...vide, ...JSON.parse(localStorage.getItem("palabre-prefs") ?? "{}"), voirArch: false }); } catch {}
  }, []);
  useEffect(() => { document.documentElement.style.setProperty("--chat-wall", p.fond); }, [p.fond]);
  const set = (n: Prefs) => { setP(n); localStorage.setItem("palabre-prefs", JSON.stringify(n)); };
  return [p, set] as const;
}

/** Épinglées en tête ; archivées masquées (ou seules, si on les affiche). */
export function trier(list: ConversationView[], p: Prefs, active: string | null) {
  return list
    .filter((c) => c.id === active || p.arch.includes(c.id) === p.voirArch)
    .sort((a, b) => Number(p.pin.includes(b.id)) - Number(p.pin.includes(a.id)));
}

type Etat = { group: boolean; admin: boolean; muted: boolean; membres: { id: string; name: string; role: string }[] };
const btn = "block w-full rounded-xl px-4 py-3 text-left hover:bg-bg2";

export function Options({ me, conversation, prefs, setPrefs, notify }: { me: string; conversation: ConversationView | null; prefs: Prefs; setPrefs: (p: Prefs) => void; notify: (s: string) => void }) {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [phone, setPhone] = useState("");
  const [favoris, setFavoris] = useState<{ id: string; body: string }[] | null>(null);
  const id = conversation?.id ?? "";
  const fermer = () => { setEtat(null); setFavoris(null); };
  const basculer = (l: string[]) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);

  async function appel(body?: object) {
    const res = await fetch(body ? "/api/options" : `/api/options?conversation=${id}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: id, ...body }) } : { cache: "no-store" }).catch(() => null);
    if (!res) return notify("Pas de connexion");
    const data = await res.json();
    if (!res.ok) return notify(data.error ?? "Action impossible");
    setEtat(data);
  }
  function position() {
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      if (!window.confirm("Envoyer votre position dans cette discussion ?")) return;
      const res = await fetchChiffre("/api/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: id, kind: "text", body: `📍 Ma position : https://maps.google.com/?q=${coords.latitude},${coords.longitude}` }) }).catch(() => null);
      notify(res?.ok ? "Position envoyée" : "Envoi impossible");
      fermer();
    }, () => notify("Position refusée ou indisponible"));
  }

  if (!conversation) {
    if (!prefs.arch.length && !prefs.voirArch) return null;
    return (
      <button type="button" onClick={() => setPrefs({ ...prefs, voirArch: !prefs.voirArch })} className="fixed bottom-40 right-4 z-40 rounded-full border border-line bg-raised px-4 py-2 text-sm text-ink shadow">
        {prefs.voirArch ? "← Discussions" : `Archivées (${prefs.arch.length})`}
      </button>
    );
  }
  return (
    <>
      <button type="button" onClick={() => void appel()} className="fixed right-3 top-20 z-40 rounded-full border border-line bg-raised px-3 py-1 text-sm text-ink shadow">⚙ Options</button>
      {etat && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={fermer}>
          <div className="max-h-[80vh] w-full max-w-sm overflow-y-auto rounded-3xl bg-raised p-3 text-ink" onClick={(e) => e.stopPropagation()}>
            {favoris ? (
              <>
                <p className="px-4 py-2 font-bold">Messages favoris</p>
                {favoris.length === 0 && <p className="px-4 py-3 text-muted">Aucun favori ici.</p>}
                {favoris.map((f) => <p key={f.id} className="mb-1 whitespace-pre-wrap break-words rounded-xl bg-bg2 px-4 py-2">{f.body}</p>)}
              </>
            ) : (
              <>
                <button className={btn} onClick={() => setPrefs({ ...prefs, pin: basculer(prefs.pin) })}>{prefs.pin.includes(id) ? "Désépingler" : "Épingler"}</button>
                <button className={btn} onClick={() => setPrefs({ ...prefs, arch: basculer(prefs.arch) })}>{prefs.arch.includes(id) ? "Désarchiver" : "Archiver"}</button>
                <button className={btn} onClick={() => void appel({ action: "mute" })}>{etat.muted ? "Réactiver les notifications" : "Mettre en sourdine"}</button>
                <button className={btn} onClick={() => setFavoris(JSON.parse(localStorage.getItem("palabre-favoris") ?? "[]").filter((f: { conv: string }) => f.conv === id))}>Messages favoris</button>
                <button className={btn} onClick={position}>Partager ma position</button>
                <div className="flex items-center gap-3 px-4 py-3">
                  Fond
                  {["transparent", "#fdf2e9", "#e8f6ee", "#eaf2fd", "#1b2030"].map((f) => (
                    <button key={f} aria-label={`Fond ${f}`} onClick={() => setPrefs({ ...prefs, fond: f })} className="h-8 w-8 rounded-full border border-line" style={{ background: f }} />
                  ))}
                </div>
                {etat.group && (
                  <div className="border-t border-line pt-2">
                    <p className="px-4 py-1 font-bold">Membres ({etat.membres.length})</p>
                    {etat.membres.map((m) => (
                      <div key={m.id} className="flex items-center gap-2 px-4 py-1 text-sm">
                        <span className="min-w-0 flex-1 truncate">{m.id === me ? "Moi" : m.name}{m.role === "admin" ? " · admin" : ""}</span>
                        {etat.admin && m.id !== me && (
                          <>
                            {m.role !== "admin" && <button onClick={() => void appel({ action: "admin", id: m.id })}>Nommer admin</button>}
                            <button className="text-red-500" onClick={() => { if (window.confirm(`Retirer ${m.name} ?`)) void appel({ action: "remove", id: m.id }); }}>Retirer</button>
                          </>
                        )}
                      </div>
                    ))}
                    {etat.admin && (
                      <div className="flex gap-2 px-4 py-2">
                        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="Numéro à ajouter" className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2" />
                        <button onClick={() => { void appel({ action: "add", phone }); setPhone(""); }}>Ajouter</button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
