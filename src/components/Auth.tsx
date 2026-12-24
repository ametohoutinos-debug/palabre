"use client";

import { useState } from "react";
import { Brand } from "@/components/Logo";
import { Btn } from "@/components/ui";
import type { PublicProfile } from "@/lib/types";

export function Auth({ onDone }: { onDone: (profile: PublicProfile, isNew: boolean) => void; onDossier: () => void }) {
  const [register, setRegister] = useState(false);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [oubli, setOubli] = useState(false);
  const [code, setCode] = useState("");
  const [recu, setRecu] = useState<{ code: string; profile: PublicProfile; isNew: boolean } | null>(null);
  const [email, setEmail] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [attente, setAttente] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password, register, email, emailCode, code: oubli ? code : "" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (data.needCode) setAttente(true);
      else if (data.code) setRecu(data);
      else onDone(data.profile, data.isNew);
    } catch (err) {
      setError((err as Error).message || "Erreur réseau");
    }
    setBusy(false);
  }

  const champ = "mt-1 w-full rounded-xl border border-line bg-raised p-3 text-[16px] outline-none focus:border-clay";

  if (recu)
    return (
      <div className="grid min-h-dvh place-items-center bg-bg px-5 text-center">
        <div className="max-w-sm space-y-4">
          <p>Notez ce code de récupération et gardez-le en lieu sûr. Il ne sera plus affiché.</p>
          <p className="select-all font-mono text-2xl">{recu.code}</p>
          <Btn full onClick={() => onDone(recu.profile, recu.isNew)}>Je l’ai noté</Btn>
        </div>
      </div>
    );

  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-5">
      <form onSubmit={envoyer} className="w-full max-w-sm space-y-4 rounded-3xl border border-line bg-panel p-6">
        <Brand size={44} animate />
        <h1 className="font-display text-2xl font-semibold">{oubli ? "Nouveau mot de passe" : register ? "Créer un compte" : "Connexion"}</h1>
        <label className="block text-sm">
          Numéro de téléphone
          <input type="tel" required autoComplete="tel" placeholder="90 12 34 56" value={phone} onChange={(e) => setPhone(e.target.value)} className={champ} />
        </label>
        {register && (
          <label className="block text-sm">
            Adresse e-mail
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={champ} />
          </label>
        )}
        {register && attente && (
          <label className="block text-sm">
            Code reçu par e-mail
            <input required inputMode="numeric" value={emailCode} onChange={(e) => setEmailCode(e.target.value)} className={champ} />
          </label>
        )}
        {oubli && (
          <label className="block text-sm">
            Code de récupération
            <input required value={code} onChange={(e) => setCode(e.target.value)} className={champ} />
          </label>
        )}
        <label className="block text-sm">
          Mot de passe (8 caractères minimum)
          <input type="password" required minLength={8} autoComplete={register ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} className={champ} />
        </label>
        {error && <p role="alert" className="text-sm text-claydeep">{error}</p>}
        <Btn type="submit" full disabled={busy}>{register ? "Créer mon compte" : "Se connecter"}</Btn>
        <button type="button" onClick={() => { setRegister(!register); setOubli(false); setError(""); }} className="w-full text-sm underline">
          {register ? "J’ai déjà un compte" : "Créer un compte"}
        </button>
        <button type="button" onClick={() => { setOubli(!oubli); setRegister(false); setError(""); }} className="w-full text-sm underline">
          {oubli ? "Retour à la connexion" : "Mot de passe oublié ?"}
        </button>
      </form>
    </div>
  );
}
