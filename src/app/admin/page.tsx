"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Report = { id: string; reporterId: string; reportedId: string; reason: string; details: string | null; createdAt: string };
type Dashboard = { stats: { users: number; activeNow: number; messages: number; groups: number }; reports: Report[] };

export default function AdminPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? "Accès au tableau de bord impossible.");
        return body as Dashboard;
      })
      .then((body) => { if (alive) setData(body); })
      .catch((e: Error) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  return (
    <main className="min-h-dvh bg-bg px-4 py-6 text-ink sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-sm font-semibold text-clay">← Retour à PALABRE</Link>
        <header className="mb-7 mt-5">
          <p className="label text-clay">Espace sécurisé</p>
          <h1 className="mt-2 font-display text-3xl font-semibold">Administration PALABRE</h1>
          <p className="mt-2 text-sm text-muted">Indicateurs de service et signalements récents. Aucun contenu de conversation n’est affiché.</p>
        </header>
        {loading && <p className="rounded-2xl border border-line bg-panel p-5 text-sm text-muted">Chargement des données…</p>}
        {error && <p role="alert" className="rounded-2xl border border-line bg-panel p-5 text-sm text-muted">{error}</p>}
        {data && <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Utilisateurs", data.stats.users],
              ["Actifs (5 min)", data.stats.activeNow],
              ["Messages", data.stats.messages],
              ["Groupes", data.stats.groups],
            ].map(([label, value]) => (
              <article key={String(label)} className="rounded-2xl border border-line bg-panel p-4">
                <p className="text-xs text-muted">{label}</p>
                <p className="mt-2 font-mono text-2xl font-semibold">{Number(value).toLocaleString("fr-FR")}</p>
              </article>
            ))}
          </section>
          <section className="mt-8">
            <h2 className="font-display text-xl font-semibold">Signalements récents</h2>
            {!data.reports.length && <p className="mt-3 rounded-2xl border border-line bg-panel p-5 text-sm text-muted">Aucun signalement pour le moment.</p>}
            <div className="mt-3 space-y-3">
              {data.reports.map((report) => (
                <article key={report.id} className="rounded-2xl border border-line bg-panel p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-bg2 px-3 py-1 text-xs font-semibold">{report.reason}</span>
                    <time className="text-xs text-muted">{new Date(report.createdAt).toLocaleString("fr-FR")}</time>
                  </div>
                  <p className="mt-3 break-all text-xs text-muted">Compte signalé : {report.reportedId}</p>
                  <p className="mt-1 break-all text-xs text-muted">Signalé par : {report.reporterId}</p>
                  {report.details && <p className="mt-3 whitespace-pre-wrap text-sm">{report.details}</p>}
                </article>
              ))}
            </div>
          </section>
        </>}
      </div>
    </main>
  );
}
