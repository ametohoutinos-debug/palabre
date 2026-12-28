"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

type InviteInfo = { title: string; members: number; expiresAt: string; remainingUses: number };

export default function InvitePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/invites?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Lien invalide.");
        if (active) setInfo(data);
      })
      .catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [token]);

  async function join() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/invites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "join", token }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 401 ? "Connectez-vous d’abord à Palabre, puis ouvrez à nouveau ce lien." : data.error || "Impossible de rejoindre le groupe.");
      setJoined(true);
      window.setTimeout(() => { window.location.href = "/"; }, 900);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-line bg-panel p-7 text-center shadow-xl">
        <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-claysoft text-3xl">👥</div>
        <p className="mb-1 text-xs font-bold uppercase tracking-[.18em] text-clay">Palabre · Invitation</p>
        <h1 className="mb-2 text-2xl font-bold">{info ? info.title : "Invitation à un groupe"}</h1>
        {info ? <p className="mb-5 text-sm text-muted">{info.members} membre(s) · lien valable jusqu’au {new Date(info.expiresAt).toLocaleDateString("fr-FR")} · {info.remainingUses} place(s) d’invitation restante(s)</p> : !error ? <p className="mb-5 text-sm text-muted">Vérification du lien…</p> : null}
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-500/10 px-3 py-3 text-sm text-red-600">{error}</p>}
        {joined ? <p className="rounded-xl bg-jade/10 px-3 py-3 text-sm font-semibold text-jade">Vous avez rejoint le groupe. Ouverture de Palabre…</p> : info && <button type="button" onClick={() => void join()} disabled={busy} className="w-full rounded-xl bg-clay px-4 py-3 font-semibold text-white transition hover:opacity-90 disabled:opacity-50">{busy ? "Connexion…" : "Rejoindre le groupe"}</button>}
        <a href="/" className="mt-5 inline-block text-sm font-medium text-muted underline underline-offset-4">Ouvrir Palabre</a>
      </section>
    </main>
  );
}
