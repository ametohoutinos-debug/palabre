"use client";

import { useEffect, useState } from "react";
import { Star, Trash2, X } from "lucide-react";

type Favorite = { id: string; conv: string; body: string };

export function Favorites({ onClose, onOpen }: { onClose: () => void; onOpen: (conversationId: string) => void }) {
  const [items, setItems] = useState<Favorite[]>([]);

  function charger() {
    try {
      const saved = JSON.parse(localStorage.getItem("palabre-favoris") ?? "[]");
      setItems(Array.isArray(saved) ? saved.filter((item): item is Favorite =>
        item && typeof item.id === "string" && typeof item.conv === "string" && typeof item.body === "string"
      ) : []);
    } catch {
      setItems([]);
    }
  }

  useEffect(() => {
    charger();
  }, []);

  function retirer(id: string) {
    const next = items.filter((item) => item.id !== id);
    setItems(next);
    try { localStorage.setItem("palabre-favoris", JSON.stringify(next)); } catch {}
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Messages favoris" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3" onClick={onClose}>
      <section className="flex max-h-[min(80vh,680px)] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-line bg-panel text-ink shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <header className="flex items-center gap-3 border-b border-line px-4 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-claysoft text-clay"><Star size={19} /></span>
          <div className="min-w-0 flex-1"><h2 className="font-bold">Messages favoris</h2><p className="text-xs text-muted">{items.length} message{items.length > 1 ? "s" : ""} enregistré{items.length > 1 ? "s" : ""} sur cet appareil</p></div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-full p-2 hover:bg-bg2"><X size={19} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {items.length === 0 ? (
            <div className="px-5 py-12 text-center"><Star size={30} className="mx-auto mb-3 text-muted" /><p className="font-semibold">Aucun favori</p><p className="mt-1 text-sm text-muted">Dans une discussion, ouvre le menu ⋯ d’un message puis choisis « Ajouter aux favoris ».</p></div>
          ) : items.map((item) => (
            <article key={item.id} className="mb-2 flex items-start gap-2 rounded-2xl border border-line bg-raised p-3">
              <button type="button" onClick={() => onOpen(item.conv)} className="min-w-0 flex-1 text-left">
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{item.body}</p>
                <span className="mt-2 inline-block text-xs font-semibold text-clay">Ouvrir la discussion →</span>
              </button>
              <button type="button" onClick={() => retirer(item.id)} aria-label="Retirer des favoris" title="Retirer des favoris" className="shrink-0 rounded-full p-2 text-muted hover:bg-bg2 hover:text-red-500"><Trash2 size={16} /></button>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
