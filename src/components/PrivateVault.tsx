"use client";

import { useEffect, useRef, useState } from "react";
import { FileLock2, LockKeyhole, Plus, Trash2, X } from "lucide-react";

type VaultItem = { id: string; name: string; kind: "note" | "file"; content: string; createdAt: string };
type VaultBlob = { salt: string; iv: string; data: string };
const storageKey = (profileId: string) => `palabre-coffre-v1:${profileId}`;
const toB64 = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
const fromB64 = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
const toBuffer = (bytes: Uint8Array): ArrayBuffer => bytes.slice().buffer as ArrayBuffer;

async function derive(pin: string, salt: Uint8Array) {
  const material = await crypto.subtle.importKey("raw", toBuffer(new TextEncoder().encode(pin)), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: toBuffer(salt), iterations: 250000, hash: "SHA-256" }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function seal(items: VaultItem[], pin: string): Promise<VaultBlob> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await derive(pin, salt);
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv: toBuffer(iv) }, key, toBuffer(new TextEncoder().encode(JSON.stringify(items))));
  return { salt: toB64(salt), iv: toB64(iv), data: toB64(new Uint8Array(data)) };
}
async function open(blob: VaultBlob, pin: string): Promise<VaultItem[]> {
  const key = await derive(pin, fromB64(blob.salt));
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: toBuffer(fromB64(blob.iv)) }, key, toBuffer(fromB64(blob.data)));
  return JSON.parse(new TextDecoder().decode(clear)) as VaultItem[];
}

export function PrivateVault({ profileId, onClose }: { profileId: string; onClose: () => void }) {
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [items, setItems] = useState<VaultItem[]>([]);
  const [unlocked, setUnlocked] = useState(false);
  const [exists, setExists] = useState(false);
  useEffect(() => { setExists(!!localStorage.getItem(storageKey(profileId))); }, [profileId]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function enter() {
    setError("");
    if (!/^\d{6,12}$/.test(pin)) return setError("Choisissez un code de 6 à 12 chiffres.");
    setBusy(true);
    try {
      const raw = localStorage.getItem(storageKey(profileId));
      if (!raw) {
        if (pin !== confirm) return setError("Les deux codes ne correspondent pas.");
        localStorage.setItem(storageKey(profileId), JSON.stringify(await seal([], pin)));
        setItems([]);
      } else {
        setItems(await open(JSON.parse(raw) as VaultBlob, pin));
      }
      setUnlocked(true);
    } catch {
      setError("Code incorrect ou coffre illisible.");
    } finally {
      setBusy(false);
    }
  }

  async function save(next: VaultItem[]) {
    setBusy(true);
    try {
      const encrypted = await seal(next, pin);
      localStorage.setItem(storageKey(profileId), JSON.stringify(encrypted));
      setItems(next);
      setError("");
    } catch {
      setError("Espace de stockage insuffisant sur cet appareil.");
    } finally {
      setBusy(false);
    }
  }

  async function addFile(file?: File) {
    if (!file) return;
    if (file.size > 1_500_000) return setError("Fichier trop volumineux : 1,5 Mo maximum.");
    const reader = new FileReader();
    reader.onload = async () => {
      const next = [{ id: crypto.randomUUID(), name: file.name, kind: "file" as const, content: String(reader.result), createdAt: new Date().toISOString() }, ...items];
      await save(next);
    };
    reader.onerror = () => setError("Lecture du fichier impossible.");
    reader.readAsDataURL(file);
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-label="Coffre privé" onClick={(e) => e.stopPropagation()} className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-line bg-panel p-5 text-ink shadow-2xl sm:rounded-3xl">
        <div className="mb-5 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-claysoft text-clay"><FileLock2 size={22} /></div>
          <div className="min-w-0 flex-1"><h2 className="font-display text-xl font-bold">Coffre privé</h2><p className="text-xs text-muted">Vos données sont chiffrées sur cet appareil.</p></div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-full p-2 hover:bg-bg2"><X size={19}/></button>
        </div>
        {!unlocked ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-bg2 p-4 text-sm text-muted"> {exists ? "Entrez votre code secret pour ouvrir votre coffre." : "Créez un code secret. Sans ce code, personne ne pourra déchiffrer vos fichiers."}</div>
            <label className="block text-sm font-semibold">Code secret (6 à 12 chiffres)<input autoComplete="off" inputMode="numeric" type="password" maxLength={12} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} className="mt-2 w-full rounded-xl border border-line bg-bg px-4 py-3 outline-none focus:border-clay" /></label>
            {!exists && <label className="block text-sm font-semibold">Confirmer le code<input autoComplete="off" inputMode="numeric" type="password" maxLength={12} value={confirm} onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ""))} className="mt-2 w-full rounded-xl border border-line bg-bg px-4 py-3 outline-none focus:border-clay" /></label>}
            {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
            <button disabled={busy} onClick={() => void enter()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-clay px-4 py-3 font-semibold text-white disabled:opacity-50"><LockKeyhole size={17}/>{busy ? "Patientez…" : exists ? "Déverrouiller" : "Créer mon coffre"}</button>
            <p className="text-xs leading-relaxed text-faint">Attention : le coffre est enregistré uniquement dans le navigateur de cet appareil. Effacer les données du navigateur ou oublier le code peut rendre les éléments irrécupérables.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm font-semibold hover:bg-bg2"><Plus size={16}/> Ajouter un fichier</button>
              <button onClick={() => { setUnlocked(false); setPin(""); setItems([]); }} className="inline-flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm font-semibold hover:bg-bg2"><LockKeyhole size={16}/> Verrouiller</button>
              <input ref={fileRef} type="file" className="hidden" onChange={(e) => { void addFile(e.target.files?.[0]); e.target.value = ""; }}/>
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-semibold">Ajouter une note privée<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Écrivez une note…" className="mt-2 w-full resize-y rounded-xl border border-line bg-bg px-3 py-2 outline-none focus:border-clay"/></label>
              <button disabled={!note.trim() || busy} onClick={() => { const next = [{ id: crypto.randomUUID(), name: "Note", kind: "note" as const, content: note.trim(), createdAt: new Date().toISOString() }, ...items]; void save(next).then(() => setNote("")); }} className="rounded-xl bg-clay px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Enregistrer la note</button>
            </div>
            <div className="border-t border-line pt-3"><p className="mb-2 text-sm font-semibold">Éléments protégés ({items.length})</p>
              {items.length === 0 ? <p className="rounded-xl border border-dashed border-line p-5 text-center text-sm text-muted">Votre coffre est vide.</p> : items.map((item) => <div key={item.id} className="mb-2 flex items-center gap-2 rounded-xl border border-line bg-bg2 p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.name}</p><p className="text-xs text-muted">{new Date(item.createdAt).toLocaleString()}</p>{item.kind === "note" && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{item.content}</p>}{item.kind === "file" && <a className="mt-1 inline-block text-xs font-semibold text-clay underline" href={item.content} download={item.name}>Télécharger le fichier</a>}</div><button aria-label="Supprimer" onClick={() => void save(items.filter((x) => x.id !== item.id))} className="rounded-lg p-2 text-muted hover:bg-bg hover:text-red-500"><Trash2 size={16}/></button></div>)}
            </div>
            {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
            <p className="text-xs text-faint">Chiffrement AES‑GCM 256 bits avec clé dérivée de votre code. Les données ne sont pas envoyées au serveur.</p>
          </div>
        )}
      </section>
    </div>
  );
}
