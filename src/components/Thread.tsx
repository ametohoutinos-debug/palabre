"use client";

import { Actions } from "./Actions";
import {
  Ban,
  Camera,
  Copy,
  Download,
  FileText,
  Flag,
  Image as ImageIcon,
  Mic,
  MoreVertical,
  Paperclip,
  Pencil,
  Reply,
  Pause,
  Play,
  Search,
  Send,
  User,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Mark } from "@/components/Logo";
import { Btn, Dots, Field, IconBtn, Sheet, Ticks, inputCls } from "@/components/ui";
import { dayKey, dayLabel, formatBytes, formatDuration, timeLabel } from "@/lib/format";
import { preparerVideo } from "@/lib/video";
import { documentToDataUrl, imageToDataUrl, blobToDataURL } from "@/lib/media";
import type {
  ConversationView,
  Kind,
  MessageView,
  MsgStatus,
  PublicProfile,
} from "@/lib/types";

export interface PendingMessage {
  id: string;
  tempId: string;
  conversationId: string;
  senderId: string;
  kind: Kind;
  body: string | null;
  mediaUrl: string | null;
  mediaName: string | null;
  mediaSize: number | null;
  durationMs: number | null;
  expiresAt: string | null;
  status: MsgStatus;
  createdAt: string;
}

export interface SendPayload {
  kind: Kind;
  body?: string | null;
  mediaUrl?: string | null;
  mediaName?: string | null;
  mediaSize?: number | null;
  durationMs?: number | null;
  expiresInHours?: number;
}

const STICKER_PREFIX = "palabre-sticker:";
const STICKER_PRESETS = [
  {
    "key": "love",
    "emoji": "😍",
    "label": "Amour",
    "motion": "sticker-pulse"
  },
  {
    "key": "heart",
    "emoji": "💖",
    "label": "Cœur",
    "motion": "sticker-heart"
  },
  {
    "key": "laugh",
    "emoji": "😂",
    "label": "Rire",
    "motion": "sticker-shake"
  },
  {
    "key": "dance",
    "emoji": "💃",
    "label": "Danse",
    "motion": "sticker-dance"
  },
  {
    "key": "cry",
    "emoji": "😭",
    "label": "Pleurer",
    "motion": "sticker-bounce"
  },
  {
    "key": "wow",
    "emoji": "😱",
    "label": "Surprise",
    "motion": "sticker-pop"
  },
  {
    "key": "fire",
    "emoji": "🔥",
    "label": "Feu",
    "motion": "sticker-flicker"
  },
  {
    "key": "party",
    "emoji": "🥳",
    "label": "Fête",
    "motion": "sticker-dance"
  },
  {
    "key": "clap",
    "emoji": "👏",
    "label": "Bravo",
    "motion": "sticker-clap"
  },
  {
    "key": "hug",
    "emoji": "🤗",
    "label": "Câlin",
    "motion": "sticker-heart"
  },
  {
    "key": "cool",
    "emoji": "😎",
    "label": "Cool",
    "motion": "sticker-float"
  },
  {
    "key": "kiss",
    "emoji": "😘",
    "label": "Bisou",
    "motion": "sticker-float"
  }
] as const;

function AnimatedSticker({ stickerKey }: { stickerKey: string }) {
  const sticker = STICKER_PRESETS.find((item) => item.key === stickerKey);
  if (!sticker) return null;
  return (
    <div className="palabre-sticker" role="img" aria-label={`Sticker ${sticker.label}`}>
      <span className={`palabre-sticker-art ${sticker.motion}`}>{sticker.emoji}</span>
      <span className="palabre-sticker-label">{sticker.label}</span>
    </div>
  );
}

/** Brouillons gardés en mémoire seulement (effacés à la fermeture). */
const brouillons = new Map<string, string>();

async function voirUneFois(id: string, conversationId: string, url: string | null, notify: (m: string) => void) {
  if (!url) return notify("Photo indisponible");
  const res = await fetch("/api/messages", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, conversationId, action: "ouvrir" }) }).catch(() => null);
  if (!res?.ok) return notify("Impossible d'ouvrir la photo");
  const fond = document.createElement("div");
  fond.style.cssText = "position:fixed;inset:0;z-index:100;background:#000;display:flex;align-items:center;justify-content:center";
  const video = url.startsWith("data:video/");
  const img = document.createElement(video ? "video" : "img") as HTMLImageElement | HTMLVideoElement;
  if (img instanceof HTMLVideoElement) { img.controls = true; img.autoplay = true; img.playsInline = true; }
  img.src = url;
  img.style.cssText = "max-width:100%;max-height:100%";
  fond.appendChild(img);
  fond.onclick = () => fond.remove();
  document.body.appendChild(fond);
}

/** *gras*, _italique_, ~barré~ et liens cliquables. */
function riche(t: string) {
  if (/^(\p{Extended_Pictographic}\uFE0F?){1,3}$/u.test(t)) return <span className="text-6xl leading-tight">{t}</span>;
  return t.split(/(https?:\/\/\S+|(?<![\p{L}\p{N}])(?:\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)(?![\p{L}\p{N}]))/gu).map((x, i) => {
    if (i % 2 === 0) return x;
    if (x.startsWith("http")) return <a key={i} href={x} target="_blank" rel="noopener noreferrer" className="underline break-all">{x}</a>;
    const c = x.slice(1, -1);
    return x[0] === "*" ? <strong key={i}>{c}</strong> : x[0] === "_" ? <em key={i}>{c}</em> : <s key={i}>{c}</s>;
  });
}

function seed(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 33 + id.charCodeAt(i)) >>> 0;
  return h;
}

/* ------------------------------------------------------------------ vocal */
function VoiceBubble({
  url,
  durationMs,
  id,
}: {
  url: string | null;
  durationMs: number | null;
  id: string;
}) {
  const [playing, setPlaying] = useState(false);
  const [pct, setPct] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);

  const bars = useMemo(() => {
    const s = seed(id);
    return Array.from({ length: 30 }, (_, i) => {
      const v = Math.sin((s % 97) + i * 0.9) * 0.5 + Math.sin(i * 2.3 + s) * 0.5;
      return 0.22 + Math.abs(v) * 0.78;
    });
  }, [id]);

  useEffect(() => {
    return () => {
      audio.current?.pause();
    };
  }, []);

  function toggle() {
    if (!url) return;
    if (!audio.current) {
      const a = new Audio(url);
      a.ontimeupdate = () => setPct(a.duration ? a.currentTime / a.duration : 0);
      a.onended = () => {
        setPlaying(false);
        setPct(0);
      };
      audio.current = a;
    }
    if (playing) {
      audio.current.pause();
      setPlaying(false);
    } else {
      void audio.current.play().catch(() => setPlaying(false));
      setPlaying(true);
    }
  }

  return (
    <div className="flex w-[min(78%,20rem)] items-center gap-3 rounded-2xl border border-line bg-bubble px-3 py-2.5">
      <button
        type="button"
        onClick={toggle}
        disabled={!url}
        aria-label={playing ? "Pause" : "Lecture du message vocal"}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-clay text-white transition-colors hover:bg-claydeep disabled:bg-line2"
      >
        {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex h-7 items-center gap-[2px]">
          {bars.map((h, i) => (
            <span
              key={i}
              className="w-[3px] shrink-0 rounded-full transition-colors"
              style={{
                height: `${Math.round(h * 100)}%`,
                background:
                  i / bars.length <= pct ? "var(--clay)" : "var(--line-strong)",
              }}
            />
          ))}
        </div>
        <p className="mt-1 font-mono text-[10.5px] text-faint tnum">
          {url ? formatDuration(durationMs ?? 0) : "audio indisponible"}
        </p>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- composeur */
function Composer({
  conversationId,
  isGroup,
  members,
  onSend,
  notify,
}: {
  conversationId: string;
  isGroup: boolean;
  members: { id: string; name: string }[];
  onSend: (p: SendPayload) => void;
  notify: (m: string) => void;
}) {
  const [replyQuote, setReplyQuote] = useState("");
  const [text, setText] = useState(() => {
    try { return localStorage.getItem(`palabre-brouillon:${conversationId}`) ?? brouillons.get(conversationId) ?? ""; } catch { return brouillons.get(conversationId) ?? ""; }
  });
  useEffect(() => {
    brouillons.set(conversationId, text);
    try { if (text) localStorage.setItem(`palabre-brouillon:${conversationId}`, text); else localStorage.removeItem(`palabre-brouillon:${conversationId}`); } catch {}
  }, [conversationId, text]);
  const [attach, setAttach] = useState(false);
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const photoRef = useRef<HTMLInputElement>(null);
  const unique = useRef(false);
  const videoRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const secsRef = useRef(0);
  const cancelRef = useRef(false);
  const lastTyping = useRef(0);
  const [emojis, setEmojis] = useState(false);
  const [stickers, setStickers] = useState(false);
  const [expiresInHours, setExpiresInHours] = useState(0);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const mentionMatch = isGroup ? text.match(/(?:^|\s)@([^\s@]*)$/) : null;
  const mentionSuggestions = mentionMatch
    ? members.filter((member) => member.name.toLowerCase().includes(mentionMatch[1].toLowerCase())).slice(0, 5)
    : [];
  function insertMention(member: { id: string; name: string }) {
    const match = text.match(/(?:^|\s)@([^\s@]*)$/);
    if (!match) return;
    const prefix = text.slice(0, text.length - match[0].length);
    setText(`${prefix}${prefix && !/\s$/.test(prefix) ? " " : ""}@${member.name} `);
    document.querySelector<HTMLTextAreaElement>("textarea[placeholder='Message…']")?.focus();
  }

  useEffect(() => {
    const reply = (e: Event) => {
      const quote = String((e as CustomEvent).detail ?? "").replace(/\s+/g, " ").slice(0, 160);
      setReplyQuote(quote);
      setText(`↪ « ${quote} »\n`);
      document.querySelector<HTMLTextAreaElement>("textarea[placeholder='Message…']")?.focus();
    };
    window.addEventListener("palabre:reply", reply);
    return () => window.removeEventListener("palabre:reply", reply);
  }, []);

  useEffect(() => {
    if (!recording) return;
    const t = window.setInterval(() => {
      secsRef.current += 1;
      setSecs(secsRef.current);
    }, 1000);
    return () => window.clearInterval(t);
  }, [recording]);

  function sondage() {
    if (!isGroup) return notify("Les sondages sont disponibles dans les groupes.");
    setPollQuestion("");
    setPollOptions(["", ""]);
    setPollOpen(true);
  }

  function envoyerSondage() {
    const question = pollQuestion.trim();
    const options = pollOptions.map((option) => option.trim()).filter(Boolean);
    if (!question) return notify("Ajoutez une question au sondage.");
    if (options.length < 2) return notify("Ajoutez au moins deux choix.");
    if (new Set(options.map((option) => option.toLocaleLowerCase())).size !== options.length) return notify("Les choix doivent être différents.");
    onSend({ kind: "text", body: `palabre-poll:v1:${JSON.stringify({ question, options })}`, expiresInHours });
    setPollOpen(false);
  }

  function contact() {
    const nom = window.prompt("Nom du contact à partager")?.trim();
    const tel = nom && window.prompt("Son numéro de téléphone")?.trim();
    if (nom && tel) onSend({ kind: "text", body: `👤 Contact\n${nom}\n${tel}`, expiresInHours });
  }

  function partagerPosition() {
    if (!navigator.geolocation) return notify("La géolocalisation est indisponible sur cet appareil.");
    notify("Recherche de votre position…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude.toFixed(6);
        const lon = position.coords.longitude.toFixed(6);
        const lien = `https://www.google.com/maps?q=${lat},${lon}`;
        onSend({ kind: "text", body: `📍 Ma position actuelle\n${lien}`, expiresInHours });
        notify("Position envoyée.");
      },
      (error) => notify(error.code === error.PERMISSION_DENIED ? "Autorisez la localisation pour partager votre position." : "Position indisponible. Réessayez dans un instant."),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 30000 },
    );
  }
  function submit() {
    const body = text.trim();
    if (!body) return;
    onSend({ kind: "text", body, expiresInHours });
    setEmojis(false);
    setText("");
    setReplyQuote("");
  }

  function typing() {
    const now = Date.now();
    if (now - lastTyping.current < 2500) return;
    lastTyping.current = now;
    void fetch("/api/typing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId, typing: true }),
    }).catch(() => {});
  }

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    try {
      const url = await imageToDataUrl(file);
      onSend({ kind: "image", mediaUrl: url, body: null, mediaName: unique.current ? "vue-unique" : null, expiresInHours });
    } catch (e) {
      notify((e as Error).message);
    }
  }

  async function pickVideo(file: File | undefined) {
    if (!file) return;
    notify("Préparation de la vidéo… restez dans cette discussion.");
    try {
      const url = await preparerVideo(file);
      onSend({ kind: "document", mediaUrl: url, mediaName: unique.current ? "vue-unique" : "video", mediaSize: Math.round(url.length * 0.75), expiresInHours });
    } catch {
      notify("Vidéo non lisible ou trop lourde.");
    }
  }

  async function pickDoc(file: File | undefined) {
    if (!file) return;
    try {
      const url = await documentToDataUrl(file);
      onSend({
        kind: "document",
        mediaUrl: url,
        mediaName: file.name,
        mediaSize: file.size,
        expiresInHours,
      });
    } catch (e) {
      notify((e as Error).message);
    }
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunks.current = [];
      cancelRef.current = false;
      secsRef.current = 0;
      setSecs(0);
      mr.ondataavailable = (e) => {
        if (e.data.size) chunks.current.push(e.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const duration = secsRef.current * 1000;
        if (cancelRef.current) {
          setRecording(false);
          return;
        }
        const blob = new Blob(chunks.current, {
          type: chunks.current[0]?.type || "audio/webm",
        });
        void blobToDataURL(blob)
          .then((url) => {
            onSend({ kind: "voice", mediaUrl: url, durationMs: duration, expiresInHours });
          })
          .catch(() => notify("Enregistrement audio impossible."))
          .finally(() => setRecording(false));
      };
      mr.start();
      recorder.current = mr;
      setRecording(true);
    } catch {
      notify("Micro indisponible : autorisez l'accès au micro dans le navigateur.");
    }
  }

  function stopRecording(send: boolean) {
    const mr = recorder.current;
    if (!mr) return;
    cancelRef.current = !send;
    try {
      mr.stop();
    } catch {
      setRecording(false);
    }
    recorder.current = null;
  }

  if (recording) {
    return (
      <div className="shrink-0 border-t border-line bg-panel px-3 py-3 sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-2xl border border-clay/50 bg-claysoft px-4 py-3">
          <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-clay" />
          <span className="font-mono text-[14px] text-claydeep tnum">
            {formatDuration(secs * 1000)}
          </span>
          <span className="min-w-0 flex-1 truncate text-[13px] text-claydeep">
            Enregistrement en cours…
          </span>
          <button
            type="button"
            onClick={() => stopRecording(false)}
            className="rounded-full px-3 py-1.5 text-[13px] font-semibold text-muted hover:bg-white/60"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => stopRecording(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-clay px-3.5 py-1.5 text-[13px] font-semibold text-white"
          >
            <Send size={13} /> Envoyer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="shrink-0 border-t border-line bg-panel px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_28px_rgba(15,23,42,0.06)] sm:px-6">
      {replyQuote && (
        <div className="mx-auto mb-2 flex w-full max-w-3xl items-center gap-2 rounded-xl border-l-[3px] border-clay bg-bg2 px-3 py-2">
          <Reply size={15} className="shrink-0 text-clay" />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-clay">Réponse à</p>
            <p className="truncate text-[12px] text-muted">{replyQuote}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setReplyQuote("");
              setText((value) => value.startsWith("↪ « ") ? value.slice(value.indexOf("\n") + 1) : value);
            }}
            aria-label="Annuler la réponse"
            title="Annuler la réponse"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div className="palabre-composer-row relative mx-auto flex w-full min-w-0 max-w-3xl items-end gap-1.5 sm:gap-2">
        <input
          ref={photoRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void pickPhoto(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={videoRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            void pickVideo(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={docRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            void pickDoc(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <IconBtn label="Joindre un fichier" onClick={() => setAttach((v) => !v)} active={attach}>
          <Paperclip size={19} />
        </IconBtn>

        {attach && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setAttach(false)} />
            <div className="absolute bottom-12 left-0 z-20 max-h-[70dvh] w-56 overflow-y-auto rounded-2xl border border-line bg-panel py-1.5 shadow-xl anim-sheet">
              {[
                { label: "Photo", icon: <Camera size={16} />, run: () => { unique.current = false; photoRef.current?.click(); } },
                { label: "Photo vue unique", icon: <span>👁</span>, run: () => { unique.current = true; photoRef.current?.click(); } },
                { label: "Vidéo", icon: <span>🎬</span>, run: () => { unique.current = false; videoRef.current?.click(); } },
                { label: "Vidéo vue unique", icon: <span>👁</span>, run: () => { unique.current = true; videoRef.current?.click(); } },
                { label: "Document", icon: <FileText size={16} />, run: () => docRef.current?.click() },
                { label: "Message vocal", icon: <Mic size={16} />, run: () => void startRecording() },
                { label: "Sondage", icon: <span>📊</span>, run: sondage },
                { label: "Contact", icon: <span>👤</span>, run: contact },
                { label: "Partager ma position", icon: <span>📍</span>, run: partagerPosition },
                { label: "Expiration : aucune", icon: <span>∞</span>, run: () => setExpiresInHours(0) },
                { label: "Expiration : 1 heure", icon: <span>⌛</span>, run: () => setExpiresInHours(1) },
                { label: "Expiration : 24 heures", icon: <span>⌛</span>, run: () => setExpiresInHours(24) },
                { label: "Expiration : 7 jours", icon: <span>⌛</span>, run: () => setExpiresInHours(168) },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setAttach(false);
                    item.run();
                  }}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[14px] hover:bg-bg2"
                >
                  <span className="text-clay">{item.icon}</span>
                  {item.label}
                </button>
              ))}
            </div>
          </>
        )}

        {emojis && (
          <div className="absolute bottom-full left-2 z-30 mb-2 grid w-[min(340px,calc(100vw-2rem))] grid-cols-8 gap-1 rounded-2xl border border-line bg-raised p-3 shadow-xl">
            <p className="col-span-8 px-1 pb-1 text-xs font-semibold text-muted">Émojis</p>
            {"😀 😂 😊 😍 😘 😎 🤔 😅 😢 😭 😡 😴 🙏 👍 👎 👏 🙌 💪 🤝 👋 ❤️ 🔥 🎉 ✨ ✅ ❌ 📌 📞 📚 💊 ☕ 🌍".split(" ").map((x) => (
              <button type="button" key={x} className="rounded-lg py-1 text-2xl hover:bg-bg2" onClick={() => setText((v) => v + x)}>{x}</button>
            ))}
          </div>
        )}
        {stickers && (
          <div className="absolute bottom-full left-2 z-30 mb-2 w-[min(360px,calc(100vw-1.5rem))] rounded-2xl border border-line bg-raised p-3 shadow-xl">
            <div className="mb-3 flex items-center justify-between"><div><p className="text-sm font-bold text-ink">Stickers animés</p><p className="text-[11px] text-muted">Choisis une animation à envoyer</p></div><button type="button" onClick={() => setStickers(false)} className="rounded-full px-2 py-1 text-xs text-muted hover:bg-bg2">Fermer</button></div>
            <div className="grid max-h-[min(48vh,340px)] grid-cols-4 gap-2 overflow-y-auto">
              {STICKER_PRESETS.map((sticker) => (
                <button type="button" key={sticker.key} title={`Envoyer : ${sticker.label}`} className="flex min-h-[88px] flex-col items-center justify-center gap-1 rounded-xl border border-line/70 bg-bg2 px-1 py-2 transition-colors hover:border-clay/60 hover:bg-claysoft" onClick={() => { onSend({ kind: "text", body: `${STICKER_PREFIX}${sticker.key}`, expiresInHours }); setStickers(false); setEmojis(false); }}>
                  <span className={`text-4xl leading-none ${sticker.motion}`}>{sticker.emoji}</span>
                  <span className="text-[10px] font-medium text-muted">{sticker.label}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-[10px] text-faint">L’animation s’affiche chez toi et chez ton correspondant.</p>
          </div>
        )}
        <button type="button" aria-label="Émojis" aria-expanded={emojis} onClick={() => { setEmojis((v) => !v); setStickers(false); }} className="palabre-emoji-toggle h-11 w-9 shrink-0 text-2xl">😊</button>
        <button type="button" aria-label="Stickers" aria-expanded={stickers} onClick={() => { setStickers((v) => !v); setEmojis(false); }} className="palabre-sticker-toggle grid h-10 w-8 shrink-0 place-items-center text-xl" title="Stickers">🧸</button>
        <select
          aria-label="Expiration du message"
          value={expiresInHours}
          onChange={(e) => setExpiresInHours(Number(e.target.value))}
          className="composer-expiry h-11 max-w-[92px] shrink-0 rounded-xl border border-line bg-raised px-1 text-[11px] text-muted outline-none focus:border-clay"
        >
          <option value={0}>Durée ∞</option>
          <option value={1}>1 heure</option>
          <option value={24}>24 heures</option>
          <option value={168}>7 jours</option>
        </select>
        {mentionSuggestions.length > 0 && (
          <div className="absolute bottom-14 left-12 z-30 max-h-56 w-64 overflow-y-auto rounded-2xl border border-line bg-panel p-1.5 shadow-xl">
            <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-faint">Mentionner un membre</p>
            {mentionSuggestions.map((member) => (
              <button key={member.id} type="button" onClick={() => insertMention(member)} className="flex w-full items-center rounded-xl px-3 py-2 text-left text-sm hover:bg-bg2">
                <span className="mr-2 grid h-7 w-7 place-items-center rounded-full bg-claysoft text-xs font-bold text-clay">{member.name.slice(0, 1).toUpperCase()}</span>
                <span className="truncate">{member.name}</span>
              </button>
            ))}
          </div>
        )}
        <textarea
          rows={1}
          value={text}
          disabled={false}
          onChange={(e) => {
            setText(e.target.value);
            typing();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Message…"
          className="palabre-message-input max-h-32 min-h-[44px] min-w-0 flex-1 resize-none rounded-2xl border border-line bg-raised px-4 py-3 text-[15px] leading-snug outline-none transition-colors placeholder:text-faint focus:border-clay"
        />

        <button
          type="button"
          onClick={() => (text.trim() ? submit() : void startRecording())}
          aria-label={text.trim() ? "Envoyer" : "Enregistrer un message vocal"}
          title={text.trim() ? "Envoyer" : "Message vocal"}
          className={`palabre-voice-send grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-white text-white shadow-lg transition-all hover:-translate-y-0.5 active:translate-y-0 ${text.trim() ? "bg-[#0f766e] shadow-[#0f766e]/30 hover:bg-[#115e59]" : "bg-[#087f5b] shadow-[#087f5b]/40 ring-4 ring-[#087f5b]/15 hover:bg-[#066747]"}`}
        >
          {text.trim() ? <Send size={19} strokeWidth={2.6} /> : <Mic size={23} strokeWidth={2.7} />}
        </button>
      </div>
      {pollOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="poll-dialog-title" className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-3" onMouseDown={(event) => { if (event.target === event.currentTarget) setPollOpen(false); }}>
          <section className="w-full max-w-md rounded-2xl border border-line bg-panel p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div><h2 id="poll-dialog-title" className="text-lg font-bold">Créer un sondage</h2><p className="mt-1 text-xs text-muted">Les membres du groupe pourront voter et changer leur choix.</p></div>
              <button type="button" onClick={() => setPollOpen(false)} className="rounded-full p-2 text-muted hover:bg-bg2" aria-label="Fermer">✕</button>
            </div>
            <label htmlFor="poll-question" className="mb-1.5 block text-sm font-semibold">Question</label>
            <textarea id="poll-question" autoFocus rows={2} maxLength={180} value={pollQuestion} onChange={(event) => setPollQuestion(event.target.value)} placeholder="Posez votre question…" className="mb-1 w-full resize-none rounded-xl border border-line bg-raised px-3 py-2.5 text-sm outline-none focus:border-clay" />
            <p className="mb-4 text-right text-[11px] text-faint">{pollQuestion.length}/180</p>
            <div className="mb-2 flex items-center justify-between"><span className="text-sm font-semibold">Choix de réponse</span><span className="text-[11px] text-muted">{pollOptions.length}/4</span></div>
            <div className="space-y-2">
              {pollOptions.map((option, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input value={option} maxLength={80} onChange={(event) => setPollOptions((current) => current.map((value, i) => i === index ? event.target.value : value))} placeholder={`Choix ${index + 1}`} aria-label={`Choix ${index + 1}`} className="min-w-0 flex-1 rounded-xl border border-line bg-raised px-3 py-2.5 text-sm outline-none focus:border-clay" />
                  {pollOptions.length > 2 && <button type="button" onClick={() => setPollOptions((current) => current.filter((_, i) => i !== index))} aria-label={`Supprimer le choix ${index + 1}`} className="rounded-lg px-3 py-2 text-muted hover:bg-bg2">✕</button>}
                </div>
              ))}
            </div>
            {pollOptions.length < 4 && <button type="button" onClick={() => setPollOptions((current) => [...current, ""])} className="mt-3 rounded-lg px-2 py-1.5 text-sm font-semibold text-clay hover:bg-claysoft">＋ Ajouter un choix</button>}
            <div className="mt-5 flex gap-2"><button type="button" onClick={() => setPollOpen(false)} className="flex-1 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold hover:bg-bg2">Annuler</button><button type="button" onClick={envoyerSondage} disabled={!pollQuestion.trim() || pollOptions.filter((option) => option.trim()).length < 2} className="flex-1 rounded-xl bg-clay px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">Créer le sondage</button></div>
          </section>
        </div>
      )}
    </div>
  );
}

function PollBubble({ m, me, notify }: { m: MessageView; me: string; notify: (message: string) => void }) {
  const prefix = "palabre-poll:v1:";
  let poll: { question: string; options: string[] } | null = null;
  try { poll = JSON.parse((m.body ?? "").slice(prefix.length)); } catch { poll = null; }
  const [votes, setVotes] = useState<Record<string, number>>(() => { try { return JSON.parse(m.pollVotes || "{}"); } catch { return {}; } });
  const [busy, setBusy] = useState(false);
  if (!poll || !Array.isArray(poll.options) || poll.options.length < 2) return <div className="rounded-xl border border-line bg-bubble p-3 text-sm">Sondage indisponible</div>;
  const counts = poll.options.map((_, index) => Object.values(votes).filter((value) => value === index).length);
  const total = Object.keys(votes).length;
  const selected = votes[me];
  async function vote(optionIndex: number) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/messages", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: m.id, conversationId: m.conversationId, action: "pollVote", optionIndex }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Vote impossible.");
      const next = JSON.parse(data.message.pollVotes || "{}") as Record<string, number>;
      setVotes(next);
    } catch (error) { notify((error as Error).message); }
    finally { setBusy(false); }
  }
  return <div className="w-[min(86%,22rem)] rounded-2xl border border-line bg-bubble p-3.5 shadow-sm">
    <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-clay"><span>📊</span> SONDAGE</div>
    <p className="mb-3 text-[15px] font-semibold leading-snug">{poll.question}</p>
    <div className="space-y-2">{poll.options.map((option, index) => {
      const pct = total ? Math.round(counts[index] / total * 100) : 0;
      return <button key={index} type="button" disabled={busy} onClick={() => void vote(index)} className={`relative w-full overflow-hidden rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${selected === index ? "border-clay bg-claysoft" : "border-line hover:bg-bg2"} disabled:opacity-70`}>
        <span className="relative z-10 flex items-center justify-between gap-2"><span>{option}</span><span className="text-xs font-semibold tabular-nums">{counts[index]} · {pct}%</span></span>
        <span className="absolute inset-y-0 left-0 bg-clay/10" style={{ width: `${pct}%` }} />
      </button>;
    })}</div>
    <p className="mt-3 text-[11px] text-faint">{total} vote(s) · {selected !== undefined ? "Votre vote est enregistré. Touchez un autre choix pour changer." : "Touchez une réponse pour voter."}</p>
  </div>;
}

/* ------------------------------------------------------------------ fil */
export function Thread({
  me,
  conversation,
  messages,
  pending,
  onSend,
  onBack,
  notify,
  onBlock,
  onReport,
  onOpenProfile,
  onRefresh,
}: {
  me: PublicProfile;
  conversation: ConversationView | null;
  messages: MessageView[];
  pending: PendingMessage[];
  onSend: (p: SendPayload) => void;
  onBack: () => void;
  notify: (m: string) => void;
  onBlock: (p: PublicProfile) => void;
  onReport: (p: PublicProfile, reason: string, details: string) => void;
  onOpenProfile: () => void;
  onRefresh: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [reporting, setReporting] = useState<PublicProfile | null>(null);
  const [confirmBlock, setConfirmBlock] = useState<PublicProfile | null>(null);
  const [reason, setReason] = useState("spam");
  const [details, setDetails] = useState("");
  const [groupPanel, setGroupPanel] = useState(false);
  const [groupState, setGroupState] = useState<{ admin: boolean; muted: boolean; membres: { id: string; name: string; role: "admin" | "member" }[] } | null>(null);
  const [groupPhone, setGroupPhone] = useState("");
  const [groupBusy, setGroupBusy] = useState(false);
  const [inviteLink, setInviteLink] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  async function modifierMessage(message: MessageView) {
    if (!conversation || conversation.type !== "group" || message.senderId !== me.id || message.kind !== "text" || message.body === "🚫 Message supprimé") return;
    if (Date.now() - new Date(message.createdAt).getTime() > 15 * 60_000) {
      notify("Modification possible pendant 15 minutes seulement.");
      return;
    }
    const next = window.prompt("Modifier votre message", message.body ?? "");
    if (next === null || next.trim() === (message.body ?? "").trim()) return;
    if (!next.trim()) return notify("Le message ne peut pas être vide.");
    try {
      const response = await fetch("/api/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: message.id, conversationId: conversation.id, action: "edit", body: next.trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Modification impossible.");
      notify("Message modifié.");
      onRefresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Modification impossible.");
    }
  }

  const isGroup = conversation?.type === "group";
  const other =
    conversation?.members.find((m) => m.id !== me.id) ?? conversation?.members[0];
  const title = isGroup ? (conversation?.title ?? "Groupe") : (other?.name ?? "Discussion");
  const onlineCount = conversation?.members.filter((m) => m.online).length ?? 0;
  const someoneTyping =
    !!conversation && conversation.members.some((m) => m.typing && m.id !== me.id);

  const all: MessageView[] = [
    ...messages,
    ...pending.map((m): MessageView => ({ ...m, expiresAt: m.expiresAt ?? null })),
  ];
  const normaliserRecherche = (value: string) =>
    value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase();
  const termeRecherche = normaliserRecherche(query.trim());
  const filtered = termeRecherche
    ? all.filter((m) => {
        const senderName = conversation?.members.find((member) => member.id === m.senderId)?.name ?? "";
        const typeLabel = m.kind === "image" ? "photo image" : m.kind === "document" ? "document fichier vidéo" : m.kind === "voice" ? "vocal audio" : "message texte";
        const contenu = [m.body ?? "", m.mediaName ?? "", senderName, typeLabel].join(" ");
        return normaliserRecherche(contenu).includes(termeRecherche);
      })
    : all;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, pending.length, conversation?.id]);

  useEffect(() => {
    setMenu(false);
    setSearching(false);
    setQuery("");
    setGroupPanel(false);
    setGroupState(null);
    setGroupPhone("");
    setInviteLink("");
  }, [conversation?.id]);

  useEffect(() => {
    if (!groupPanel || !conversation || !isGroup) return;
    let cancelled = false;
    void fetch(`/api/options?conversation=${encodeURIComponent(conversation.id)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Chargement du groupe impossible.");
        if (!cancelled) setGroupState(data);
      })
      .catch((error) => notify((error as Error).message));
    return () => { cancelled = true; };
  }, [groupPanel, conversation?.id, isGroup, notify]);

  async function inviteAction(action: "create" | "revoke") {
    if (!conversation || inviteBusy) return;
    setInviteBusy(true);
    try {
      const res = await fetch("/api/invites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, conversationId: conversation.id }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gestion du lien impossible.");
      setInviteLink(data.url ?? "");
      if (action === "create" && data.url) {
        try { await navigator.clipboard.writeText(data.url); notify("Lien créé et copié. Valable 7 jours, jusqu’à 100 utilisations."); }
        catch { notify("Lien créé. Copiez-le depuis le champ."); }
      } else notify("Lien d’invitation révoqué.");
    } catch (error) { notify((error as Error).message); }
    finally { setInviteBusy(false); }
  }

  async function groupAction(action: "mute" | "add" | "remove" | "admin", id?: string) {
    if (!conversation || groupBusy) return;
    setGroupBusy(true);
    try {
      const res = await fetch("/api/options", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: conversation.id, action, ...(id ? { id } : {}), ...(action === "add" ? { phone: groupPhone } : {}) }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Action impossible.");
      setGroupState(data);
      if (action === "add") setGroupPhone("");
      notify(action === "mute" ? (data.muted ? "Groupe mis en sourdine." : "Notifications du groupe réactivées.") : action === "add" ? "Membre ajouté." : action === "admin" ? "Administrateur mis à jour." : "Membre retiré.");
    } catch (error) { notify((error as Error).message); }
    finally { setGroupBusy(false); }
  }

  if (!conversation) {
    return (
      <div className="relative flex h-full flex-col items-center justify-center overflow-hidden bg-bg px-8 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="images/email-fond.jpg"
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.22] mix-blend-multiply"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(60% 55% at 50% 50%, transparent, var(--bg) 78%)",
          }}
        />
        <div className="relative flex flex-col items-center gap-4">
          <span className="text-clay">
            <Mark size={54} />
          </span>
          <p className="font-display text-[22px] font-semibold">
            La palabre commence
          </p>
          <p className="max-w-sm text-[14px] leading-relaxed text-muted">
            Choisissez une discussion dans la liste, recherchez un contact par
            son numéro, ou créez un groupe pour réunir tout le monde.
          </p>
        </div>
      </div>
    );
  }

  const subtitle = someoneTyping ? (
    <span className="inline-flex items-center gap-1.5 text-clay">
      en train d'écrire
      <Dots className="text-clay" />
    </span>
  ) : isGroup ? (
    `${conversation.members.length} membres · ${onlineCount} en ligne`
  ) : other?.online ? (
    <span className="text-jade">en ligne</span>
  ) : (
    <span className="truncate">{other?.about ?? ""}</span>
  );

  let lastDay = "";

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg">
      {/* En-tête de discussion */}
      <header className="flex shrink-0 items-center gap-3 border-b border-line bg-panel px-3 py-2.5 sm:px-5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Retour aux discussions"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-bg2 lg:hidden"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <Avatar
          name={title}
          seed={conversation.id}
          photoUrl={isGroup ? conversation.photoUrl : other?.photoUrl}
          group={isGroup}
          size={40}
          online={!isGroup && !!other?.online}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold leading-tight">{title}</p>
          <p className="truncate text-[12.5px]">{subtitle}</p>
        </div>

        {searching ? (
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher dans la discussion"
            className="min-w-0 flex-1 rounded-full border border-line bg-raised px-4 py-2 text-[14px] outline-none focus:border-clay sm:max-w-64"
          />
        ) : (
          <IconBtn label="Rechercher" onClick={() => setSearching(true)}>
            <Search size={18} />
          </IconBtn>
        )}

        <div className="relative">
          <IconBtn label="Options" onClick={() => setMenu((v) => !v)} active={menu}>
            <MoreVertical size={18} />
          </IconBtn>
          {menu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
              <div className="absolute right-0 top-11 z-20 w-60 overflow-hidden rounded-2xl border border-line bg-panel py-1.5 shadow-xl anim-sheet">
                <button
                  type="button"
                  onClick={() => {
                    setMenu(false);
                    onOpenProfile();
                  }}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[14px] hover:bg-bg2"
                >
                  <User size={16} className="text-muted" /> Mon profil
                </button>
                {isGroup && (
                  <button type="button" onClick={() => { setMenu(false); setGroupPanel(true); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[14px] hover:bg-bg2">
                    <User size={16} className="text-muted" /> Gérer le groupe
                  </button>
                )}
                {!isGroup && other && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMenu(false);
                        setReporting(other);
                      }}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[14px] hover:bg-bg2"
                    >
                      <Flag size={16} className="text-muted" /> Signaler
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenu(false);
                        setConfirmBlock(other);
                      }}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[14px] text-clay hover:bg-claysoft"
                    >
                      <Ban size={16} /> Bloquer
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </header>

      {groupPanel && isGroup && (
        <div role="dialog" aria-modal="true" aria-label="Gestion du groupe" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-3">
          <section className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-panel p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Gestion du groupe</h2><p className="text-xs text-muted">{conversation.members.length} membres · {title}</p></div><button type="button" onClick={() => setGroupPanel(false)} className="rounded-full p-2 hover:bg-bg2" aria-label="Fermer"><X size={19} /></button></div>
            <button type="button" disabled={groupBusy} onClick={() => void groupAction("mute")} className="mb-4 flex w-full items-center justify-between rounded-xl border border-line px-3 py-3 text-sm font-semibold hover:bg-bg2"><span>{groupState?.muted ? "Réactiver les notifications" : "Mettre en sourdine"}</span><span className="text-xs text-muted">{groupState?.muted ? "Désactivées" : "Activées"}</span></button>
            {groupState?.admin && <div className="mb-4 rounded-xl border border-line p-3"><p className="mb-2 text-sm font-semibold">Lien d’invitation</p><p className="mb-2 text-xs text-muted">Partagez un lien valable 7 jours, limité à 100 utilisations. Vous pouvez le révoquer à tout moment.</p><div className="flex gap-2"><button type="button" disabled={inviteBusy} onClick={() => void inviteAction("create")} className="flex-1 rounded-lg bg-clay px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">{inviteBusy ? "Patientez…" : "Créer / renouveler le lien"}</button><button type="button" disabled={inviteBusy} onClick={() => void inviteAction("revoke")} className="rounded-lg border border-line px-3 py-2 text-sm hover:bg-bg2 disabled:opacity-40">Révoquer</button></div>{inviteLink && <div className="mt-2 flex gap-2"><input readOnly value={inviteLink} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-lg border border-line bg-raised px-2 py-2 text-xs" /><button type="button" onClick={() => void navigator.clipboard.writeText(inviteLink).then(() => notify("Lien copié."), () => notify("Copie impossible sur ce navigateur."))} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold"><Copy size={14} /></button></div>}</div>}
            {groupState?.admin && <div className="mb-4 rounded-xl border border-line p-3"><p className="mb-2 text-sm font-semibold">Ajouter un membre par numéro</p><div className="flex gap-2"><input value={groupPhone} onChange={(e) => setGroupPhone(e.target.value)} placeholder="Numéro de téléphone" className="min-w-0 flex-1 rounded-lg border border-line bg-raised px-3 py-2 text-sm outline-none focus:border-clay" /><button type="button" disabled={groupBusy || groupPhone.trim().length < 5} onClick={() => void groupAction("add")} className="rounded-lg bg-clay px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">Ajouter</button></div></div>}
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Participants</p>
            <div className="space-y-2">{(groupState?.membres ?? conversation.members.map((m) => ({ id: m.id, name: m.name, role: m.role }))).map((m) => <div key={m.id} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2.5"><span className="min-w-0 flex-1 truncate text-sm font-medium">{m.name}{m.id === me.id ? " (vous)" : ""}</span><span className="text-xs text-muted">{m.role === "admin" ? "Admin" : "Membre"}</span>{groupState?.admin && m.id !== me.id && m.role !== "admin" && <button type="button" disabled={groupBusy} onClick={() => void groupAction("admin", m.id)} className="rounded-lg border border-line px-2 py-1 text-xs hover:bg-bg2">Promouvoir</button>}{groupState?.admin && m.id !== me.id && <button type="button" disabled={groupBusy} onClick={() => { if (window.confirm("Retirer " + m.name + " du groupe ?")) void groupAction("remove", m.id); }} className="rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-bg2">Retirer</button>}</div>)}</div>
            {!groupState?.admin && <p className="mt-3 text-xs text-muted">Seuls les administrateurs peuvent ajouter ou retirer des membres et nommer des administrateurs.</p>}
          </section>
        </div>
      )}

      {searching && query && (
        <div className="shrink-0 border-b border-line bg-bg2 px-5 py-2 font-mono text-[11.5px] text-muted tnum">
          {filtered.length} message(s) pour « {query} »
        </div>
      )}

      {/* Fil + gouttière de temps */}
      <div ref={scrollRef} className="chat-bg bg-[var(--chat-wall,transparent)] scroll-slim min-h-0 flex-1 overflow-y-auto px-3 sm:px-6">
        <div className="mx-auto max-w-3xl pb-4 pt-2">
          {filtered.length === 0 && (
            <p className="py-16 text-center text-[13.5px] text-faint">
              {query ? "Aucun message ne correspond." : "Aucun message pour l'instant."}
            </p>
          )}
          {filtered.map((m, i) => {
            const mine = m.senderId === me.id;
            const day = dayKey(m.createdAt);
            const showDay = day !== lastDay;
            lastDay = day;
            const sender = conversation.members.find((x) => x.id === m.senderId);
            const isNew = i >= filtered.length - 3;
            return (
              <div key={m.id}>
                {m.pinnedAt && <div className="mb-1 flex justify-center"><span className="rounded-full border border-clay/30 bg-claysoft px-3 py-1 text-[11px] font-semibold text-claydeep">📌 Message épinglé</span></div>}
                {showDay && (
                  <div className="flex justify-center py-4">
                    <span className="rounded-full border border-line/70 bg-panel/90 px-3 py-1 text-[11px] font-medium text-muted shadow-sm backdrop-blur">
                      {dayLabel(m.createdAt)}
                    </span>
                  </div>
                )}
                <div
                  className={`flex items-start ${isNew ? "anim-msg" : ""}`}
                  style={isNew ? { animationDelay: `${(i % 3) * 45}ms` } : undefined}
                >
                  <div
                    className={`flex min-w-0 flex-1 px-1 py-0.5 ${mine ? "justify-end" : "justify-start"}`}
                  >
                    {m.kind === "text" && (m.body ?? "").startsWith("palabre-poll:v1:") && (
                      <PollBubble m={m} me={me.id} notify={notify} />
                    )}
                    {m.kind === "text" && !(m.body ?? "").startsWith("palabre-poll:v1:") && (
                      (m.body ?? "").startsWith(STICKER_PREFIX) ? (
                        <AnimatedSticker stickerKey={(m.body ?? "").slice(STICKER_PREFIX.length)} />
                      ) : (
                        <div
                          className={`group max-w-[min(86%,34rem)] whitespace-pre-wrap break-words rounded-2xl border px-3.5 py-2.5 text-[14.5px] leading-[1.45] shadow-sm ${
                            mine
                              ? "rounded-br-md border-transparent bg-[#d9fdd3] text-[#173b2b] dark:bg-[#075e54] dark:text-white"
                              : "rounded-bl-md border-line bg-white text-[#202c33] dark:bg-[#202c33] dark:text-[#e9edef]"
                          }`}
                        >
                          {isGroup && !mine && sender && (
                            <span className="label mb-1 block" style={{ color: "var(--clay)" }}>{sender.name}</span>
                          )}
                          {riche(m.body ?? "")}
                          <div className="mt-1 flex justify-end">
                            <button
                              type="button"
                              title="Répondre à ce message"
                              aria-label="Répondre à ce message"
                              onClick={() => window.dispatchEvent(new CustomEvent("palabre:reply", { detail: m.body ?? "" }))}
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] opacity-50 transition hover:bg-black/5 hover:opacity-100 focus:opacity-100 dark:hover:bg-white/10 sm:opacity-0 sm:group-hover:opacity-100"
                            >
                              <Reply size={13} />
                              <span>Répondre</span>
                            </button>
                            {mine && isGroup && m.body !== "🚫 Message supprimé" && !((m.body ?? "").startsWith("palabre-poll:v1:")) && Date.now() - new Date(m.createdAt).getTime() <= 15 * 60_000 && (
                              <button type="button" title="Modifier ce message" aria-label="Modifier ce message" onClick={() => void modifierMessage(m)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] opacity-50 transition hover:bg-black/5 hover:opacity-100 focus:opacity-100 dark:hover:bg-white/10 sm:opacity-0 sm:group-hover:opacity-100">
                                <Pencil size={13} />
                                <span>Modifier</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    )}

                    {m.kind === "image" && (
                      <div
                        className={`max-w-[min(80%,20rem)] overflow-hidden rounded-2xl border bg-bubble p-1.5 ${
                          mine ? "border-clay/40" : "border-line"
                        }`}
                      >
                        {m.mediaName === "vue-unique" ? (
                          <button type="button" disabled={mine} className="px-4 py-3 text-[14px]" onClick={() => voirUneFois(m.id, m.conversationId, m.mediaUrl, notify)}>
                            👁 {mine ? "Photo à vue unique envoyée" : "Voir la photo (une seule fois)"}
                          </button>
                        ) : m.mediaUrl ? (
                          <button
                            type="button"
                            onClick={() => m.mediaUrl && window.open(m.mediaUrl, "_blank")}
                            className="block w-full overflow-hidden rounded-xl"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={m.mediaUrl}
                              alt={m.body || "Photo envoyée"}
                              className="max-h-[300px] w-full rounded-xl object-cover"
                              loading="lazy"
                            />
                          </button>
                        ) : (
                          <p className="px-2 py-6 text-center text-[13px] text-faint">
                            Photo indisponible
                          </p>
                        )}
                        {m.body && (
                          <p className="px-2.5 pb-1 pt-2 text-[14px] leading-snug">
                            {m.body}
                          </p>
                        )}
                      </div>
                    )}

                    {m.kind === "document" &&
                      (m.mediaName === "vue-unique" ? (
                        <button type="button" disabled={mine} className="rounded-2xl border border-line bg-bubble px-4 py-3 text-[14px]" onClick={() => voirUneFois(m.id, m.conversationId, m.mediaUrl, notify)}>
                          👁 {mine ? "Vidéo à vue unique envoyée" : "Voir la vidéo (une seule fois)"}
                        </button>
                      ) : m.mediaUrl?.startsWith("data:video/") ? (
                        <video src={m.mediaUrl} controls playsInline preload="metadata" className="max-h-80 w-[min(80%,22rem)] rounded-2xl bg-black" />
                      ) : m.mediaUrl ? (
                        <a
                          href={m.mediaUrl}
                          download={m.mediaName ?? "document"}
                          className="flex w-[min(80%,22rem)] items-center gap-3 rounded-2xl border border-line bg-bubble px-3 py-2.5 transition-colors hover:bg-bg2"
                        >
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-claysoft text-clay">
                            <FileText size={18} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13.5px] font-semibold">
                              {m.mediaName}
                            </span>
                            <span className="block font-mono text-[11px] text-faint tnum">
                              {formatBytes(m.mediaSize ?? 0)}
                            </span>
                          </span>
                          <Download size={16} className="shrink-0 text-muted" />
                        </a>
                      ) : (
                        <div className="flex w-[min(80%,22rem)] items-center gap-3 rounded-2xl border border-line bg-bubble px-3 py-2.5">
                          <FileText size={18} className="text-faint" />
                          <span className="truncate text-[13.5px]">{m.mediaName}</span>
                        </div>
                      ))}

                    {m.kind === "voice" && (
                      <VoiceBubble
                        id={m.id}
                        url={m.mediaUrl}
                        durationMs={m.durationMs}
                      />
                    )}
                  </div>

                  <div className="self-end pr-1"><Actions m={m} me={me.id} notify={notify} /></div>

                  <div className="flex shrink-0 flex-col items-end gap-1 self-end pb-1 pl-1.5">
                    <span className="font-mono text-[10px] text-faint tnum">
                      {timeLabel(m.createdAt)}
                    </span>
                    {m.expiresAt && (
                      <span title={`Expire le ${new Date(m.expiresAt).toLocaleString()}`} className="text-[10px] text-muted">⏳</span>
                    )}
                    {mine && <Ticks status={m.status} className="text-faint" />}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Composer key={conversation.id} conversationId={conversation.id} isGroup={isGroup} members={conversation.members.filter((member) => member.id !== me.id).map(({ id, name }) => ({ id, name }))} onSend={onSend} notify={notify} />

      {/* Signalement */}
      {reporting && (
        <Sheet
          title="Signaler cet utilisateur"
          subtitle={reporting.name}
          onClose={() => setReporting(null)}
        >
          <div className="space-y-4">
            <div className="space-y-2">
              {[
                ["spam", "Spam ou arnaque"],
                ["harcèlement", "Harcèlement"],
                ["usurpation", "Usurpation de compte"],
                ["contenu", "Contenu choquant"],
                ["autre", "Autre motif"],
              ].map(([value, label]) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-[14.5px] transition-colors ${
                    reason === value
                      ? "border-clay bg-claysoft"
                      : "border-line hover:bg-bg2"
                  }`}
                >
                  <input
                    type="radio"
                    name="reason"
                    value={value}
                    checked={reason === value}
                    onChange={() => setReason(value)}
                    className="accent-[var(--clay)]"
                  />
                  {label}
                </label>
              ))}
            </div>
            <Field label="Précisions (facultatif)">
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="Décrivez ce qui s'est passé…"
                className={inputCls}
              />
            </Field>
            <Btn
              full
              variant="danger"
              onClick={() => {
                onReport(reporting, reason, details);
                setReporting(null);
                setDetails("");
              }}
            >
              <Flag size={15} /> Envoyer le signalement
            </Btn>
            <p className="text-center text-[12px] leading-relaxed text-faint">
              Le signalement est anonyme : l'utilisateur signalé n'est pas
              prévenu.
            </p>
          </div>
        </Sheet>
      )}

      {/* Blocage */}
      {confirmBlock && (
        <Sheet
          title={`Bloquer ${confirmBlock.name} ?`}
          onClose={() => setConfirmBlock(null)}
        >
          <div className="space-y-4">
            <p className="text-[14.5px] leading-relaxed text-muted">
              Cette personne ne pourra plus vous écrire, vous ne verrez plus ses
              messages et elle disparaîtra de vos contacts. Vous pourrez la
              débloquer à tout moment depuis les paramètres.
            </p>
            <Btn
              full
              variant="danger"
              onClick={() => {
                onBlock(confirmBlock);
                setConfirmBlock(null);
              }}
            >
              <Ban size={15} /> Bloquer {confirmBlock.name}
            </Btn>
            <Btn full variant="ghost" onClick={() => setConfirmBlock(null)}>
              <X size={15} /> Annuler
            </Btn>
          </div>
        </Sheet>
      )}
    </div>
  );
}
