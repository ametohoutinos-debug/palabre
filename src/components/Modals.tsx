"use client";

import {
  Bell,
  Check,
  Image as ImageIcon,
  LogOut,
  Moon,
  Search,
  Share2,
  ShieldCheck,
  Sun,
  Wifi,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Btn, Field, SectionLabel, Sheet, Toggle, inputCls } from "@/components/ui";
import { formatPhone } from "@/lib/format";
import { imageToDataUrl } from "@/lib/media";
import type { PublicProfile } from "@/lib/types";

async function post(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Erreur réseau");
  return data;
}

/* ------------------------------------------------------- création de groupe */
export function NewGroupModal({
  me,
  onClose,
  onCreated,
  notify,
}: {
  me: PublicProfile;
  onClose: () => void;
  onCreated: (id: string) => void;
  notify: (m: string) => void;
}) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<(PublicProfile & { blocked: boolean })[]>([]);
  const [picked, setPicked] = useState<PublicProfile[]>([]);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const id = ++seq.current;
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/contacts?q=${encodeURIComponent(q)}`);
        if (!res.ok || seq.current !== id) return;
        const data = await res.json();
        if (seq.current === id) setList((data.contacts ?? []).filter((c: PublicProfile & { blocked: boolean }) => !c.blocked));
      } catch {
        /* réseau faible */
      }
    }, 220);
    return () => window.clearTimeout(t);
  }, [q]);

  function toggle(p: PublicProfile) {
    setPicked((prev) =>
      prev.some((x) => x.id === p.id)
        ? prev.filter((x) => x.id !== p.id)
        : [...prev, p],
    );
  }

  async function create() {
    setBusy(true);
    try {
      const data = await post("/api/conversations", "POST", {
        type: "group",
        title: title.trim(),
        memberIds: picked.map((p) => p.id),
      });
      onCreated(data.id);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      title="Nouveau groupe"
      subtitle={`${picked.length} membre(s) sélectionné(s)`}
      onClose={onClose}
    >
      <div className="space-y-5">
        <Field label="Nom du groupe">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 40))}
            placeholder="Ex. : Comité du quartier"
            className={inputCls}
          />
        </Field>

        <div>
          <SectionLabel>Participants</SectionLabel>
          {picked.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {picked.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggle(p)}
                  className="inline-flex items-center gap-2 rounded-full border border-clay bg-claysoft py-1 pl-1 pr-3 text-[13px] font-semibold text-claydeep"
                >
                  <Avatar name={p.name} seed={p.id} size={24} />
                  {p.name.split(" ")[0]}
                  <span aria-hidden>×</span>
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 rounded-xl border border-line bg-raised px-3">
            <Search size={15} className="text-faint" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Rechercher un contact"
              className="min-w-0 flex-1 bg-transparent py-2.5 text-[14px] outline-none placeholder:text-faint"
            />
          </div>

          <div className="mt-2 max-h-64 overflow-y-auto scroll-slim">
            {list.map((c) => {
              const on = picked.some((p) => p.id === c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggle(c)}
                  className="flex w-full items-center gap-3 border-b border-line px-1 py-2.5 text-left hover:bg-bg2"
                >
                  <Avatar name={c.name} seed={c.id} photoUrl={c.photoUrl} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold">
                      {c.name}
                    </span>
                    <span className="block truncate text-[12.5px] text-muted">
                      {c.about}
                    </span>
                  </span>
                  <span
                    className={`grid h-6 w-6 place-items-center rounded-full border ${
                      on ? "border-clay bg-clay text-white" : "border-line2"
                    }`}
                  >
                    {on && <Check size={13} />}
                  </span>
                </button>
              );
            })}
            {!list.length && (
              <p className="py-6 text-center text-[13px] text-faint">
                Aucun contact disponible.
              </p>
            )}
          </div>
        </div>

        <Btn
          full
          disabled={busy || title.trim().length < 2 || picked.length < 1}
          onClick={() => void create()}
        >
          Créer le groupe
        </Btn>
        <p className="text-center text-[12px] text-faint">
          Vous serez administrateur du groupe. {me.name.split(" ")[0]} figure
          automatiquement parmi les membres.
        </p>
      </div>
    </Sheet>
  );
}

/* --------------------------------------------------------------- profil */
const STATUS_IDEAS = [
  "Disponible",
  "En atelier",
  "Occupé, plus tard",
  "Ne pas déranger",
  "Sur la route",
];

export function ProfileModal({
  me,
  welcome,
  onClose,
  onSave,
  notify,
}: {
  me: PublicProfile;
  welcome?: boolean;
  onClose: () => void;
  onSave: (p: Partial<PublicProfile>) => void;
  notify: (m: string) => void;
}) {
  const [name, setName] = useState(me.name === "Utilisateur Palabre" ? "" : me.name);
  const [about, setAbout] = useState(me.about);
  const [photo, setPhoto] = useState<string | null>(me.photoUrl);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    try {
      setPhoto(await imageToDataUrl(file));
    } catch (e) {
      notify((e as Error).message);
    }
  }

  async function shareContact() {
    const contactName = name.trim() || me.name;
    const message = `Retrouve-moi sur Palabre !\nNom : ${contactName}\nTéléphone : ${me.phone}\nApplication : https://palabre-jswa.onrender.com`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `Contact Palabre · ${contactName}`, text: message });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
        notify("Coordonnées copiées. Vous pouvez les partager.");
      } else {
        notify("Le partage n’est pas disponible sur ce navigateur.");
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") notify("Impossible de partager ce contact.");
    }
  }

  async function save() {
    setBusy(true);
    try {
      await post("/api/profile", "POST", { name, about, photoUrl: photo });
      onSave({ name, about, photoUrl: photo });
      onClose();
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const valid = name.trim().length >= 2;

  return (
    <Sheet
      title={welcome ? "Bienvenue sur Palabre" : "Mon profil"}
      subtitle={formatPhone(me.phone)}
      onClose={onClose}
    >
      <div className="space-y-5">
        {welcome && (
          <div className="rounded-xl border border-clay/40 bg-claysoft px-4 py-3 text-[13.5px] leading-relaxed text-claydeep">
            Choisissez votre nom et votre statut : c'est ce que verront vos
            contacts.
          </div>
        )}

        <div className="flex items-center gap-4">
          <Avatar
            name={name || "Nouveau"}
            seed={me.id}
            photoUrl={photo}
            size={78}
          />
          <div className="flex flex-col gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-full border border-line2 px-4 py-2 text-[13px] font-semibold hover:bg-bg2"
            >
              <ImageIcon size={15} /> Choisir une photo
            </button>
            {photo && (
              <button
                type="button"
                onClick={() => setPhoto(null)}
                className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[13px] text-muted hover:text-clay"
              >
                <Trash2 size={14} /> Retirer
              </button>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-bg2 px-4 py-3">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">Mon identifiant PALABRE</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all text-[12px] text-ink">{me.id}</code>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(me.id);
                  notify("Identifiant PALABRE copié.");
                } catch {
                  notify("Copie impossible sur ce navigateur.");
                }
              }}
              className="shrink-0 rounded-lg border border-line2 px-3 py-2 text-[12px] font-semibold hover:bg-panel"
            >
              Copier
            </button>
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-faint">Un contact peut vous retrouver en collant cet identifiant dans la recherche Contacts.</p>
        </div>

        <button
          type="button"
          onClick={() => void shareContact()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line2 px-4 py-3 text-[13.5px] font-semibold hover:bg-bg2"
        >
          <Share2 size={16} /> Partager mon contact Palabre
        </button>

        <Field label="Nom affiché" hint="Visible par tous vos contacts.">
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 40))}
            placeholder="Ex. : Awa Diop"
            className={inputCls}
          />
        </Field>

        <Field label="Statut">
          <input
            value={about}
            onChange={(e) => setAbout(e.target.value.slice(0, 90))}
            placeholder="Ex. : Toujours joignable le soir"
            className={inputCls}
          />
        </Field>

        <div className="flex flex-wrap gap-2">
          {STATUS_IDEAS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setAbout(s)}
              className="rounded-full border border-line px-3 py-1.5 text-[12.5px] text-muted hover:border-clay hover:text-clay"
            >
              {s}
            </button>
          ))}
        </div>

        <Btn full disabled={!valid || busy} onClick={() => void save()}>
          Enregistrer
        </Btn>
      </div>
    </Sheet>
  );
}

/* ----------------------------------------------------------- paramètres */
export function SettingsModal({
  me,
  theme,
  setTheme,
  blocked,
  onUnblock,
  onLogout,
  onClose,
  onDossier,
  notify,
}: {
  me: PublicProfile;
  theme: "light" | "dark";
  setTheme: (t: "light" | "dark") => void;
  blocked: PublicProfile[];
  onUnblock: (id: string) => void;
  onLogout: () => void;
  onClose: () => void;
  onDossier: () => void;
  notify: (m: string) => void;
}) {
  const [notif, setNotif] = useState(false);
  const [readReceipts, setReadReceipts] = useState(me.readReceiptsEnabled !== false);
  const [presenceEnabled, setPresenceEnabled] = useState(me.presenceEnabled !== false);
  const [dataSaver, setDataSaver] = useState(false);

  useEffect(() => {
    setDataSaver(localStorage.getItem("palabre-economie-donnees") === "1");
    setNotif(
      typeof Notification !== "undefined" &&
        Notification.permission === "granted" &&
        localStorage.getItem("palabre-notif") === "1",
    );
  }, []);

  function toggleDataSaver(v: boolean) {
    setDataSaver(v);
    localStorage.setItem("palabre-economie-donnees", v ? "1" : "0");
    window.dispatchEvent(new CustomEvent("palabre-data-saver", { detail: v }));
    notify(v ? "Économie de données activée." : "Économie de données désactivée.");
  }

  async function toggleReadReceipts(v: boolean) {
    const previous = readReceipts;
    setReadReceipts(v);
    try {
      await post("/api/profile", "POST", { readReceiptsEnabled: v });
      notify(v ? "Accusés de lecture activés." : "Accusés de lecture désactivés.");
    } catch (e) {
      setReadReceipts(previous);
      notify((e as Error).message);
    }
  }

  async function togglePresence(v: boolean) {
    const previous = presenceEnabled;
    setPresenceEnabled(v);
    try {
      await post("/api/profile", "POST", { presenceEnabled: v });
      notify(v ? "Visibilité en ligne activée." : "Votre présence est masquée.");
    } catch (e) {
      setPresenceEnabled(previous);
      notify((e as Error).message);
    }
  }

  async function toggleNotif(v: boolean) {
    if (!v) {
      setNotif(false);
      localStorage.removeItem("palabre-notif");
      return;
    }
    if (typeof Notification === "undefined") {
      notify("Ce navigateur ne prend pas en charge les notifications.");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      notify("Permission de notification refusée.");
      return;
    }
    setNotif(true);
    localStorage.setItem("palabre-notif", "1");
    new Notification("Palabre", { body: "Notifications activées." });
  }

  return (
    <Sheet title="Paramètres" subtitle={formatPhone(me.phone)} onClose={onClose}>
      <div className="space-y-7">
        <div>
          <SectionLabel>Apparence</SectionLabel>
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-line p-1.5">
            {([
              ["light", "Clair", <Sun key="s" size={15} />],
              ["dark", "Sombre", <Moon key="m" size={15} />],
            ] as const).map(([value, label, icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => setTheme(value)}
                className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-[14px] font-semibold transition-colors ${
                  theme === value
                    ? "bg-clay text-white"
                    : "text-muted hover:bg-bg2"
                }`}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <SectionLabel>Notifications</SectionLabel>
          <div className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
            <Bell size={17} className="text-clay" />
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold">
                Notifications push
              </span>
              <span className="block text-[12.5px] text-muted">
                {notif
                  ? "Activées sur cet appareil"
                  : "Désactivées — FCM en production"}
              </span>
            </span>
            <Toggle checked={notif} onChange={(v) => void toggleNotif(v)} label="Notifications" />
          </div>
        </div>

        <div>
          <SectionLabel>Économie de données</SectionLabel>
          <div className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
            <Wifi size={18} className="text-clay" />
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold">Mode économie de données</span>
              <span className="block text-[12.5px] text-muted">
                Synchronisation moins fréquente et présence envoyée moins souvent. Les messages continuent de fonctionner.
              </span>
            </span>
            <Toggle checked={dataSaver} onChange={toggleDataSaver} label="Économie de données" />
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-faint">
            Ce mode réduit la consommation, mais ne rend pas la connexion Internet gratuite.
          </p>
        </div>

        <div>
          <SectionLabel>Confidentialité</SectionLabel>
          <div className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
            <ShieldCheck size={17} className="text-clay" />
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold">Accusés de lecture</span>
              <span className="block text-[12.5px] text-muted">
                {readReceipts ? "Les autres voient quand vous avez lu leurs messages." : "Votre lecture reste privée dans les discussions et les groupes."}
              </span>
            </span>
            <Toggle checked={readReceipts} onChange={(v) => void toggleReadReceipts(v)} label="Accusés de lecture" />
          </div>
          <div className="mt-2 flex items-center gap-3 rounded-xl border border-line px-4 py-3">
            <ShieldCheck size={17} className="text-clay" />
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold">Statut en ligne</span>
              <span className="block text-[12.5px] text-muted">
                {presenceEnabled ? "Vos contacts peuvent voir quand vous êtes en ligne et quand vous écrivez." : "Votre présence et vos indicateurs de saisie sont masqués."}
              </span>
            </span>
            <Toggle checked={presenceEnabled} onChange={(v) => void togglePresence(v)} label="Statut en ligne" />
          </div>
        </div>

        <div>
          <SectionLabel>Contacts bloqués ({blocked.length})</SectionLabel>
          {blocked.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-4 py-4 text-[13px] text-faint">
              Vous n'avez bloqué personne. Le blocage se fait depuis le menu d'une
              discussion.
            </p>
          ) : (
            <div className="space-y-2">
              {blocked.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5"
                >
                  <Avatar name={b.name} seed={b.id} size={34} />
                  <span className="min-w-0 flex-1 truncate text-[14px]">{b.name}</span>
                  <button
                    type="button"
                    onClick={() => onUnblock(b.id)}
                    className="rounded-full border border-line2 px-3 py-1.5 text-[12.5px] font-semibold hover:text-clay"
                  >
                    Débloquer
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <SectionLabel>Compte</SectionLabel>
          <div className="rounded-xl border border-line px-4 py-3">
            <p className="text-[14.5px] font-semibold">{me.name}</p>
            <p className="font-mono text-[13px] text-muted">
              {formatPhone(me.phone)}
            </p>
            <p className="mt-2 text-[12px] leading-relaxed text-faint">
              Le numéro sert d'identifiant : aucune adresse e-mail n'est
              demandée.
            </p>
          </div>
        </div>

        <div className="space-y-2 border-t border-line pt-5">
          <button
            type="button"
            onClick={async () => {
              const ok = await fetch("/api/health", { cache: "no-store" }).then((r) => r.ok).catch(() => false);
              if (!ok) return notify("Connexion nécessaire pour mettre à jour.");
              notify("Mise à jour en cours…");
              await (await navigator.serviceWorker?.getRegistration())?.update().catch(() => {});
              await Promise.all((await caches.keys()).map((c) => caches.delete(c)));
              window.location.reload();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14.5px] hover:bg-bg2"
          >
            <span className="text-clay">↻</span> Mettre à jour l&apos;application
          </button>
          <button
            type="button"
            onClick={onDossier}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14.5px] hover:bg-bg2"
          >
            <span className="text-clay">▸</span> Architecture & schéma de la base
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14.5px] text-clay hover:bg-claysoft"
          >
            <LogOut size={16} /> Se déconnecter
          </button>
        </div>
      </div>
    </Sheet>
  );
}
