"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Report = { id: string; reporterId: string; reportedId: string; reason: string; details: string | null; status: "pending" | "resolved"; createdAt: string };
type User = { id: string; name: string; phone: string; suspendedAt: string | null };
type Dashboard = { stats: { users: number; activeNow: number; messages: number; groups: number }; reports: Report[]; users: User[] };

export default function AdminPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const res = await fetch("/api/admin", { cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? "Accès au tableau de bord impossible.");
    setData(body as Dashboard);
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin", { cache: "no-store" })
      .then(async (res) => { const body = await res.json().catch(() => ({})); if (!res.ok) throw new Error(body.error ?? "Accès au tableau de bord impossible."); return body as Dashboard; })
      .then((body) => { if (alive) setData(body); })
      .catch((e: Error) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const action = async (key: string, payload: Record<string, string>) => {
    setBusy(key); setNotice(""); setError("");
    try {
      const res = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Action impossible.");
      setNotice(body.message ?? "Modification enregistrée.");
      await refresh();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  };

  return (
    <main className="min-h-dvh bg-bg px-4 py-6 text-ink sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-sm font-semibold text-clay">← Retour à PALABRE</Link>
        <header className="mb-7 mt-5"><p className="label text-clay">Espace sécurisé</p><h1 className="mt-2 font-display text-3xl font-semibold">Administration PALABRE</h1><p className="mt-2 text-sm text-muted">Modération des comptes et signalements. Aucun contenu de conversation n’est affiché.</p></header>
        {loading && <p className="rounded-2xl border border-line bg-panel p-5 text-sm text-muted">Chargement…</p>}
        {error && <p role="alert" className="mb-4 rounded-xl border border-red-300 bg-panel p-3 text-sm">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-xl border border-line bg-panel p-3 text-sm">{notice}</p>}
        {data && <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[["Utilisateurs", data.stats.users], ["Actifs (5 min)", data.stats.activeNow], ["Messages", data.stats.messages], ["Groupes", data.stats.groups]].map(([label, value]) => <article key={String(label)} className="rounded-2xl border border-line bg-panel p-4"><p className="text-xs text-muted">{label}</p><p className="mt-2 font-mono text-2xl font-semibold">{Number(value).toLocaleString("fr-FR")}</p></article>)}
          </section>
          <section className="mt-8"><h2 className="font-display text-xl font-semibold">Signalements</h2><div className="mt-3 space-y-3">
            {!data.reports.length && <p className="rounded-2xl border border-line bg-panel p-5 text-sm text-muted">Aucun signalement.</p>}
            {data.reports.map((r) => <article key={r.id} className="rounded-2xl border border-line bg-panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="rounded-full bg-bg2 px-3 py-1 text-xs font-semibold">{r.reason} · {r.status === "resolved" ? "Traité" : "À traiter"}</span><time className="text-xs text-muted">{new Date(r.createdAt).toLocaleString("fr-FR")}</time></div>
              <p className="mt-3 break-all text-xs text-muted">Compte signalé : {r.reportedId}</p><p className="mt-1 break-all text-xs text-muted">Signalé par : {r.reporterId}</p>
              {r.details && <p className="mt-3 whitespace-pre-wrap text-sm">{r.details}</p>}
              <button disabled={busy === r.id || r.status === "resolved"} onClick={() => void action(r.id, { action: "resolve-report", reportId: r.id })} className="mt-3 rounded-lg border border-line px-3 py-2 text-xs font-semibold disabled:opacity-50">{busy === r.id ? "Traitement…" : r.status === "resolved" ? "Déjà traité" : "Marquer comme traité"}</button>
            </article>)}
          </div></section>
          <section className="mt-8"><h2 className="font-display text-xl font-semibold">Comptes utilisateurs</h2><div className="mt-3 space-y-2">
            {data.users.map((u) => <article key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel p-3"><div className="min-w-0"><p className="font-semibold">{u.name}</p><p className="break-all text-xs text-muted">{u.phone} · {u.id}</p><p className="text-xs text-muted">{u.suspendedAt ? "Compte suspendu" : "Compte actif"}</p></div><button disabled={busy === u.id} onClick={() => void action(u.id, { action: u.suspendedAt ? "reactivate-user" : "suspend-user", profileId: u.id })} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold disabled:opacity-50">{busy === u.id ? "…" : u.suspendedAt ? "Réactiver" : "Suspendre"}</button></article>)}
            {!data.users.length && <p className="text-sm text-muted">Aucun compte.</p>}
          </div></section>
        </>}
      </div>
    </main>
  );
}
