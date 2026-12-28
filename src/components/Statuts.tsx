"use client";
import { useState } from "react";
import { readAsDataURL } from "@/lib/media";

function Media({ src, className }: { src: string; className: string }) {
  return src.startsWith("data:video/")
    ? <video src={src} controls playsInline preload="metadata" className={className} />
    : <img src={src} alt="" className={className} />;
}

type S = { id: string; profileId: string; name: string; text: string; image: string | null; createdAt: string };

function reduire(f: File) {
  return new Promise<string>((ok, ko) => {
    const img = new Image();
    img.onload = () => {
      const r = Math.min(1, 900 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = img.width * r;
      c.height = img.height * r;
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL("image/jpeg", 0.7));
    };
    img.onerror = ko;
    img.src = URL.createObjectURL(f);
  });
}

export function Statuts({ me, notify }: { me: string; notify: (s: string) => void }) {
  const [list, setList] = useState<S[] | null>(null);
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);

  async function charger() {
    const res = await fetch("/api/statuses", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return notify("Statuts indisponibles (erreur " + (res?.status ?? "réseau") + ")");
    setList((await res.json()).statuses);
  }
  async function publier() {
    const res = await fetch("/api/statuses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, image }) }).catch(() => null);
    if (!res?.ok) return notify("Publication impossible");
    setText("");
    setImage(null);
    void charger();
  }

  return (
    <>
      <button type="button" onClick={() => void charger()} className="fixed bottom-24 right-4 z-40 rounded-full bg-clay px-4 py-3 text-sm font-semibold text-white shadow-lg">◎ Statuts</button>
      {list && (
        <div role="dialog" aria-modal="true" aria-label="Statuts" className="fixed inset-0 z-[70] overflow-y-auto bg-bg p-4 text-ink">
          <div className="mx-auto max-w-md">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xl font-bold">Statuts (24 h)</h2>
              <button type="button" onClick={() => setList(null)} className="px-3 py-2">Fermer</button>
            </div>
            <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Quoi de neuf ?" className="w-full rounded-2xl border border-line bg-raised p-3" />
            {image && <Media src={image} className="my-2 max-h-60 rounded-2xl" />}
            <div className="my-2 flex items-center justify-between gap-3">
              <label className="cursor-pointer text-sm underline">
                Ajouter une photo ou vidéo
                <input type="file" accept="image/*,video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) if (!f.type.startsWith("video/")) void reduire(f).then(setImage).catch(() => notify("Image non lisible"));
                  else if (f.size > 1_000_000) notify("Vidéo trop lourde : 1 Mo maximum (quelques secondes).");
                  else void readAsDataURL(f).then(setImage).catch(() => notify("Vidéo non lisible"));
                  e.target.value = ""; }} />
              </label>
              <button type="button" onClick={() => void publier()} className="rounded-full bg-clay px-5 py-2 font-semibold text-white">Publier</button>
            </div>
            {list.length === 0 && <p className="py-6 text-center text-muted">Aucun statut pour le moment.</p>}
            {list.map((s) => (
              <article key={s.id} className="mb-3 rounded-2xl border border-line bg-raised p-3">
                <p className="text-sm font-semibold">{s.profileId === me ? "Moi" : s.name}
                  <span className="ml-2 font-normal text-faint">{new Date(s.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
                </p>
                {s.image && <Media src={s.image} className="my-2 w-full rounded-xl" />}
                <p className="whitespace-pre-wrap break-words">{s.text}</p>
                {s.profileId === me && (
                  <button type="button" className="mt-1 text-sm text-red-500" onClick={() => void fetch(`/api/statuses?id=${s.id}`, { method: "DELETE" }).then(charger)}>Supprimer</button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
