"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Camera, ChevronLeft, ChevronRight, CirclePlus, Clock3, Eye, EyeOff, ImagePlus, Loader2, Pause, Play, Send, Trash2, Video, X } from "lucide-react";
import { preparerVideo } from "@/lib/video";
import { Avatar } from "@/components/Avatar";

type S = { id: string; profileId: string; name: string; text: string; image: string | null; reactions: string | null; createdAt: string };
type Group = { profileId: string; name: string; items: S[] };

function Media({ src, className }: { src: string; className: string }) {
  return src.startsWith("data:video/")
    ? <video src={src} controls playsInline autoPlay className={className} />
    : <img src={src} alt="Statut" className={className} />;
}

function reduire(f: File) {
  return new Promise<string>((ok, ko) => {
    const img = new Image();
    img.onload = () => {
      const r = Math.min(1, 1000 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = img.width * r;
      c.height = img.height * r;
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL("image/jpeg", 0.76));
    };
    img.onerror = ko;
    img.src = URL.createObjectURL(f);
  });
}

function heure(date: string) {
  return new Date(date).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export function Statuts({ me, notify }: { me: string; notify: (s: string) => void }) {
  const [list, setList] = useState<S[]>([]);
  const [opened, setOpened] = useState(false);
  const [composer, setComposer] = useState(false);
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [viewer, setViewer] = useState<{ group: number; item: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState<string[]>([]);
  const [showMuted, setShowMuted] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("palabre-statuts-masques") ?? "[]");
      if (Array.isArray(saved)) setMuted(saved.filter((id): id is string => typeof id === "string"));
    } catch {}
  }, []);

  function masquer(profileId: string) {
    setMuted((previous) => {
      const next = previous.includes(profileId) ? previous.filter((id) => id !== profileId) : [...previous, profileId];
      try { localStorage.setItem("palabre-statuts-masques", JSON.stringify(next)); } catch {}
      return next;
    });
  }

  const charger = useCallback(async () => {
    const res = await fetch("/api/statuses", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      notify("Impossible de charger les statuts.");
      return;
    }
    const data = await res.json();
    setList(Array.isArray(data.statuses) ? data.statuses : []);
  }, [notify]);

  useEffect(() => {
    const ouvrir = () => {
      setOpened(true);
      void charger();
    };
    window.addEventListener("palabre:statuts", ouvrir);
    return () => window.removeEventListener("palabre:statuts", ouvrir);
  }, [charger]);

  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, Group>();
    for (const s of [...list].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))) {
      if (!map.has(s.profileId)) map.set(s.profileId, { profileId: s.profileId, name: s.profileId === me ? "Mon statut" : s.name, items: [] });
      map.get(s.profileId)!.items.push(s);
    }
    return [...map.values()].sort((a, b) => a.profileId === me ? -1 : b.profileId === me ? 1 : +new Date(b.items[b.items.length - 1].createdAt) - +new Date(a.items[a.items.length - 1].createdAt));
  }, [list, me]);

  const visibleGroups = useMemo(() => groups.filter((group) => group.profileId === me || !muted.includes(group.profileId)), [groups, me, muted]);
  const mutedGroups = groups.filter((group) => group.profileId !== me && muted.includes(group.profileId));
  const current = viewer ? visibleGroups[viewer.group]?.items[viewer.item] : null;
  const avancer = useCallback((direction: 1 | -1) => {
    if (!viewer) return;
    const group = visibleGroups[viewer.group];
    if (!group) return setViewer(null);
    const nextItem = viewer.item + direction;
    if (nextItem >= 0 && nextItem < group.items.length) return setViewer({ ...viewer, item: nextItem });
    const nextGroup = viewer.group + direction;
    if (nextGroup >= 0 && nextGroup < visibleGroups.length) {
      setViewer({ group: nextGroup, item: direction > 0 ? 0 : visibleGroups[nextGroup].items.length - 1 });
    } else setViewer(null);
  }, [visibleGroups, viewer]);

  useEffect(() => {
    if (!viewer || paused || !current) return;
    const t = window.setTimeout(() => avancer(1), current.image?.startsWith("data:video/") ? 12000 : 6000);
    return () => window.clearTimeout(t);
  }, [viewer, paused, current, avancer]);

  async function publier() {
    if ((!text.trim() && !image) || publishing) return;
    setPublishing(true);
    try {
      const res = await fetch("/api/statuses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, image }) });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Publication impossible.");
      }
      setText("");
      setImage(null);
      setComposer(false);
      await charger();
      notify("Statut publié !");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setPublishing(false);
    }
  }

  async function reagir(s: S, emoji: string) {
    const res = await fetch("/api/statuses", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: s.id, emoji }) }).catch(() => null);
    if (!res?.ok) return notify("Réaction impossible.");
    await charger();
  }

  async function supprimer(s: S) {
    const res = await fetch(`/api/statuses?id=${encodeURIComponent(s.id)}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return notify("Suppression impossible.");
    setViewer(null);
    await charger();
    notify("Statut supprimé.");
  }

  function choisirFichier(f?: File) {
    if (!f) return;
    if (f.type.startsWith("video/")) {
      notify("Préparation de la vidéo…");
      void preparerVideo(f).then(setImage).catch(() => notify("Vidéo non lisible ou trop lourde."));
    } else if (f.type.startsWith("image/")) {
      void reduire(f).then(setImage).catch(() => notify("Image non lisible."));
    } else notify("Choisis une photo ou une vidéo.");
  }

  return (
    <>
      {opened && (
        <div role="dialog" aria-modal="true" aria-label="Statuts" className="fixed inset-0 z-[70] overflow-y-auto bg-bg text-ink">
          <div className="mx-auto min-h-full w-full max-w-xl">
            <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-panel/95 px-4 py-4 backdrop-blur">
              <button type="button" onClick={() => { setOpened(false); setComposer(false); setViewer(null); }} className="grid h-10 w-10 place-items-center rounded-full hover:bg-bg2" aria-label="Fermer"><X size={21} /></button>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-bold">Statuts</h2>
                <p className="text-xs text-muted">Les publications disparaissent après 24 heures</p>
              </div>
              <button type="button" onClick={() => { setComposer(true); setViewer(null); }} className="flex items-center gap-2 rounded-full bg-clay px-4 py-2.5 text-sm font-semibold text-white shadow-sm">
                <CirclePlus size={18} /> Ajouter
              </button>
            </header>

            {composer && (
              <section className="border-b border-line bg-panel p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-semibold">Créer un statut</h3>
                  <button type="button" onClick={() => { setComposer(false); setImage(null); setText(""); }} className="rounded-full p-2 hover:bg-bg2" aria-label="Annuler"><X size={18} /></button>
                </div>
                <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Quoi de neuf ?" className="min-h-28 w-full resize-none rounded-2xl border border-line bg-raised p-4 text-[15px] outline-none focus:border-clay" />
                {image && <div className="relative mt-3 overflow-hidden rounded-2xl bg-black">{image.startsWith("data:video/") ? <video src={image} controls playsInline className="max-h-72 w-full object-contain" /> : <img src={image} alt="Aperçu du statut" className="max-h-72 w-full object-contain" />}<button type="button" onClick={() => setImage(null)} className="absolute right-2 top-2 rounded-full bg-black/60 p-2 text-white" aria-label="Retirer le média"><X size={16} /></button></div>}
                <div className="mt-3 flex items-center justify-between gap-3">
                  <label className="flex cursor-pointer items-center gap-2 rounded-full border border-line px-4 py-2.5 text-sm font-semibold hover:bg-bg2">
                    <ImagePlus size={18} /> Photo / vidéo
                    <input type="file" accept="image/*,video/*" className="hidden" onChange={(e) => { choisirFichier(e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                  <button type="button" disabled={publishing || (!text.trim() && !image)} onClick={() => void publier()} className="flex items-center gap-2 rounded-full bg-clay px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40">
                    {publishing ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />} Publier
                  </button>
                </div>
              </section>
            )}

            <section className="p-4">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">Récents</h3>
              <button type="button" onClick={() => setComposer(true)} className="mb-3 flex w-full items-center gap-3 rounded-2xl border border-line bg-panel p-3 text-left hover:bg-bg2">
                <span className="relative">
                  <Avatar name="Mon statut" seed={me} size={54} />
                  <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full border-2 border-panel bg-clay text-white"><CirclePlus size={14} /></span>
                </span>
                <span className="min-w-0 flex-1"><span className="block font-semibold">Mon statut</span><span className="block text-sm text-muted">{visibleGroups.find(g => g.profileId === me)?.items.length ? "Appuie pour ajouter une mise à jour" : "Partager une photo, vidéo ou pensée"}</span></span>
                <Camera size={20} className="text-muted" />
              </button>

              {groups.filter(g => g.profileId !== me).map((g) => {
                const index = groups.indexOf(g);
                const last = g.items[g.items.length - 1];
                return (
                  <div key={g.profileId} className="mb-2 flex w-full items-center gap-2 rounded-2xl border border-line bg-panel p-2 transition-colors hover:bg-bg2">
                    <button type="button" onClick={() => setViewer({ group: index, item: 0 })} className="flex min-w-0 flex-1 items-center gap-3 p-1 text-left">
                      <span className="rounded-full p-[3px]" style={{ background: "conic-gradient(#16a36a 0deg 300deg, #aab5ad 300deg 360deg)" }}>
                        <span className="block rounded-full bg-panel p-[3px]"><Avatar name={g.name} seed={g.profileId} size={48} /></span>
                      </span>
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{g.name}</span><span className="block text-xs text-muted">{heure(last.createdAt)} · {g.items.length} statut{g.items.length > 1 ? "s" : ""}</span></span>
                      {last.image ? (last.image.startsWith("data:video/") ? <Video size={17} className="text-muted" /> : <Camera size={17} className="text-muted" />) : <span className="text-xs text-muted">Texte</span>}
                    </button>
                    <button type="button" onClick={() => masquer(g.profileId)} title="Masquer les statuts de ce contact" aria-label={`Masquer les statuts de ${g.name}`} className="rounded-full p-2 text-muted hover:bg-bg2 hover:text-clay"><EyeOff size={17} /></button>
                  </div>
                );
              })}
              {!visibleGroups.some(g => g.profileId !== me) && <div className="rounded-2xl border border-dashed border-line px-5 py-10 text-center"><Clock3 size={28} className="mx-auto mb-3 text-muted" /><p className="font-semibold">Aucun statut récent</p><p className="mt-1 text-sm text-muted">Les statuts de tes contacts apparaîtront ici.</p></div>}
              {mutedGroups.length > 0 && (
                <div className="mt-5">
                  <button type="button" onClick={() => setShowMuted((value) => !value)} className="flex w-full items-center justify-between rounded-xl border border-line px-3 py-3 text-left text-sm font-semibold hover:bg-bg2">
                    <span>Statuts masqués ({mutedGroups.length})</span>
                    <span className="text-xs text-muted">{showMuted ? "Masquer" : "Afficher"}</span>
                  </button>
                  {showMuted && <div className="mt-2 space-y-2">{mutedGroups.map((group) => (
                    <div key={group.profileId} className="flex items-center gap-3 rounded-xl border border-line bg-panel p-3">
                      <Avatar name={group.name} seed={group.profileId} size={38} />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{group.name}</span>
                      <button type="button" onClick={() => masquer(group.profileId)} className="flex items-center gap-1 rounded-full border border-line px-3 py-2 text-xs font-semibold hover:bg-bg2"><Eye size={14} /> Réafficher</button>
                    </div>
                  ))}</div>}
                </div>
              )}
              {visibleGroups.some(g => g.profileId === me) && (
                <div className="mt-5">
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Mes mises à jour</h3>
                  {visibleGroups.find(g => g.profileId === me)!.items.map((s) => (
                    <div key={s.id} className="mb-2 flex items-center gap-3 rounded-xl bg-panel p-3">
                      <span className="h-12 w-12 overflow-hidden rounded-xl bg-bg2">{s.image ? (s.image.startsWith("data:video/") ? <video src={s.image} className="h-full w-full object-cover" /> : <img src={s.image} alt="" className="h-full w-full object-cover" />) : <span className="grid h-full place-items-center text-xs font-bold">Aa</span>}</span>
                      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{s.text || (s.image?.startsWith("data:video/") ? "Vidéo" : "Photo")}</span><span className="text-xs text-muted">{heure(s.createdAt)}</span></span>
                      <button type="button" onClick={() => void supprimer(s)} className="rounded-full p-2 text-red-500 hover:bg-bg2" aria-label="Supprimer le statut"><Trash2 size={17} /></button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {viewer && current && (
        <div role="dialog" aria-modal="true" aria-label="Lecture du statut" className="fixed inset-0 z-[90] flex items-center justify-center bg-black">
          <div className="relative flex h-[100dvh] w-full max-w-lg flex-col overflow-hidden bg-[#101010] sm:h-[min(92dvh,850px)] sm:rounded-2xl">
            <div className="absolute inset-x-0 top-0 z-20 flex gap-1 px-3 pt-3">
              {visibleGroups[viewer.group].items.map((s, i) => <div key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30"><div key={`${s.id}-${viewer.item}`} className="h-full rounded-full bg-white" style={{ width: i < viewer.item ? "100%" : i > viewer.item ? "0%" : paused ? "35%" : "100%", transformOrigin: "left", animation: i === viewer.item && !paused ? `status-progress ${current.image?.startsWith("data:video/") ? 12 : 6}s linear forwards` : "none" }} /></div>)}
            </div>
            <header className="absolute inset-x-0 top-5 z-20 flex items-center gap-3 bg-gradient-to-b from-black/65 to-transparent px-4 pb-8 pt-3 text-white">
              <Avatar name={visibleGroups[viewer.group].name} seed={visibleGroups[viewer.group].profileId} size={38} />
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{visibleGroups[viewer.group].name}</p><p className="text-xs text-white/70">{heure(current.createdAt)}</p></div>
              <button type="button" onClick={() => setPaused(v => !v)} className="rounded-full p-2 hover:bg-white/15" aria-label={paused ? "Reprendre" : "Mettre en pause"}>{paused ? <Play size={19} /> : <Pause size={19} />}</button>
              {current.profileId === me && <button type="button" onClick={() => void supprimer(current)} className="rounded-full p-2 hover:bg-white/15" aria-label="Supprimer"><Trash2 size={19} /></button>}
              <button type="button" onClick={() => { setViewer(null); setOpened(true); }} className="rounded-full p-2 hover:bg-white/15" aria-label="Fermer"><X size={22} /></button>
            </header>
            <div className="flex min-h-0 flex-1 items-center justify-center" onClick={() => setPaused(v => !v)}>
              {current.image ? <Media src={current.image} className="max-h-full max-w-full object-contain" /> : <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#155e55] via-[#345d75] to-[#43366e] px-9 text-center"><p className="whitespace-pre-wrap break-words text-3xl font-bold leading-relaxed text-white">{current.text}</p></div>}
            </div>
            {current.image && current.text && <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-6 pb-10 pt-16 text-center text-lg font-medium text-white">{current.text}</div>}
            {current.profileId !== me && <div className="absolute inset-x-0 bottom-10 z-30 flex items-center justify-center gap-2" onClick={(e) => e.stopPropagation()}>{["❤️", "👍", "😂", "🔥", "👏"].map((emoji) => <button key={emoji} type="button" onClick={() => void reagir(current, emoji)} className="grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-black/60 text-2xl shadow-lg backdrop-blur hover:scale-110">{emoji}</button>)}</div>}
            {current.reactions && <div className="absolute bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-sm text-white">{Object.values((() => { try { return JSON.parse(current.reactions) as Record<string,string>; } catch { return {}; } })()).join(" ")}</div>}
            <button type="button" onClick={() => avancer(-1)} className="absolute bottom-0 left-0 top-24 z-10 w-[30%]" aria-label="Statut précédent" />
            <button type="button" onClick={() => avancer(1)} className="absolute bottom-0 right-0 top-24 z-10 w-[70%]" aria-label="Statut suivant" />
          </div>
          <style jsx>{`@keyframes status-progress { from { transform: scaleX(0); } to { transform: scaleX(1); } }`}</style>
        </div>
      )}
    </>
  );
}
