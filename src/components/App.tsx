"use client";

import { Options, trier, usePrefs } from "./Options";
import { Statuts } from "./Statuts";
import { fetchChiffre } from "@/lib/e2e";
import { Call } from "@/components/Call";
import { Notify } from "@/components/Notify";
import { LockKeyhole, Moon, Settings as SettingsIcon, Star, Sun } from "lucide-react";
import { Favorites } from "./Favorites";
import { PrivateVault } from "./PrivateVault";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Auth } from "@/components/Auth";
import { Brand, Mark } from "@/components/Logo";
import { NewGroupModal, ProfileModal, SettingsModal } from "@/components/Modals";
import { Rail } from "@/components/Rail";
import { Thread, type PendingMessage, type SendPayload } from "@/components/Thread";
import { IconBtn, Toast } from "@/components/ui";
import type {
  ConversationView,
  MessageView,
  PublicProfile,
  SyncResponse,
} from "@/lib/types";

type ModalName = null | "profile" | "settings" | "new-group";

const byTime = (a: { createdAt: string }, b: { createdAt: string }) =>
  +new Date(a.createdAt) - +new Date(b.createdAt);

export default function App() {
  const router = useRouter();
  const [booted, setBooted] = useState(false);
  const [me, setMe] = useState<PublicProfile | null>(null);
  const [conversations, setConversations] = useState<ConversationView[]>([]);
  const [messages, setMessages] = useState<MessageView[]>([]);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [blocked, setBlocked] = useState<PublicProfile[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [tab, setTab] = useState<"discussions" | "contacts">("discussions");
  const [modal, setModal] = useState<ModalName>(null);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [toast, setToast] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [offline, setOffline] = useState(false);
  const [dataSaver, setDataSaver] = useState(false);
  const [prefs, setPrefs] = usePrefs();

  const activeRef = useRef<string | null>(null);
  const meRef = useRef<PublicProfile | null>(null);
  const seqRef = useRef(0);
  const syncInFlightRef = useRef(false);
  const seenRef = useRef<Set<string>>(new Set());
  const primedRef = useRef(false);
  const notifRef = useRef(false);

  const notify = useCallback((m: string) => setToast(m), []);

  /* ---------------------------------------------------------- thème */
  useEffect(() => {
    const saved = localStorage.getItem("palabre-theme");
    const prefers =
      window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
    setTheme(saved === "dark" || saved === "light" ? saved : prefers ? "dark" : "light");
    notifRef.current = localStorage.getItem("palabre-notif") === "1";
    setDataSaver(localStorage.getItem("palabre-economie-donnees") === "1");
    // Active automatiquement l'économie de données sur les réseaux 2G/Save-Data,
    // uniquement si l'utilisateur n'a pas encore choisi son réglage.
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; addEventListener?: (type: string, listener: () => void) => void } }).connection;
    const adaptNetwork = () => {
      if (localStorage.getItem("palabre-economie-donnees") !== null) return;
      if (connection?.saveData || connection?.effectiveType === "slow-2g" || connection?.effectiveType === "2g") {
        setDataSaver(true);
        localStorage.setItem("palabre-economie-donnees", "1");
      }
    };
    adaptNetwork();
    connection?.addEventListener?.("change", adaptNetwork);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("palabre-theme", theme);
  }, [theme]);

  useEffect(() => {
    const update = (event: Event) => setDataSaver((event as CustomEvent<boolean>).detail === true);
    window.addEventListener("palabre-data-saver", update);
    return () => window.removeEventListener("palabre-data-saver", update);
  }, []);

  /* ------------------------------------------------------ synchronisation */
  const pushNotif = useCallback((title: string, body: string) => {
    setToast(`${title} · ${body}`);
    if (notifRef.current && typeof Notification !== "undefined" && document.hidden) {
      try {
        new Notification(title, { body, tag: "palabre" });
      } catch {
        /* ignoré */
      }
    }
  }, []);

  /* ouverture sans réseau : on affiche d'abord la dernière copie gardée sur l'appareil */
  useEffect(() => {
    void navigator.serviceWorker?.register("/sw.js").catch(() => {});
    try {
      const c = JSON.parse(localStorage.getItem("palabre-cache") ?? "null");
      if (!c?.me) return;
      setMe(c.me);
      meRef.current = c.me;
      setConversations(c.conversations ?? []);
      setBooted(true);
    } catch {}
  }, []);

  const sync = useCallback(async () => {
    // Une seule synchronisation à la fois : les requêtes lentes ne doivent
    // pas s'annuler mutuellement et empêcher l'affichage des nouveaux messages.
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    const conv = activeRef.current;
    const seq = ++seqRef.current;
    try {
      const res = await fetchChiffre(
        `/api/sync${conv ? `?conversation=${conv}` : ""}`,
        { cache: "no-store" },
      );
      if (res.status === 401) {
        localStorage.removeItem("palabre-cache");
        setMe(null);
        meRef.current = null;
        setBooted(true);
        return;
      }
      if (!res.ok || seq !== seqRef.current || conv !== activeRef.current) return;
      const data: SyncResponse = await res.json();
      if (seq !== seqRef.current || conv !== activeRef.current) return;

      setOffline(false);
      setMe(data.me);
      meRef.current = data.me;
      setBlocked(data.blocked);
      setConversations(data.conversations);
      setBooted(true);
      try {
        const old = JSON.parse(localStorage.getItem("palabre-cache") ?? "null");
        const msgs = old?.me?.id === data.me.id ? old.msgs ?? {} : {};
        if (conv) msgs[conv] = data.messages.slice(-50).map((m) => (m.mediaUrl?.startsWith("data:") ? { ...m, mediaUrl: null } : m));
        localStorage.setItem("palabre-cache", JSON.stringify({ me: data.me, conversations: data.conversations, msgs }));
      } catch {}

      if (conv) {
        const server = data.messages;
        setMessages((prev) => {
          const map = new Map(server.map((m) => [m.id, m]));
          const extras = prev.filter((m) => !map.has(m.id));
          return [...extras, ...server].sort(byTime);
        });
      } else {
        setMessages([]);
      }

      for (const c of data.conversations) {
        const lm = c.lastMessage;
        if (!lm || seenRef.current.has(lm.id)) continue;
        seenRef.current.add(lm.id);
        if (!primedRef.current || lm.senderId === data.me.id || c.id === conv) continue;
        const sender = c.members.find((m) => m.id === lm.senderId);
        const title =
          c.type === "group"
            ? `${sender?.name ?? c.title ?? "Groupe"} · ${c.title ?? ""}`
            : (sender?.name ?? "Nouveau message");
        const body =
          lm.kind === "text"
            ? (lm.body ?? "")
            : lm.kind === "image"
              ? "📷 Photo reçue"
              : lm.kind === "document"
                ? `Document · ${lm.mediaName ?? ""}`
                : "Message vocal reçu";
        pushNotif(title, body);
      }
      primedRef.current = true;
      setBooted(true);
    } catch {
      // Connexion faible : on marque l'état et on retentera au prochain battement.
      if (seq === seqRef.current) {
        setOffline(true);
        try {
          const saved: MessageView[] = JSON.parse(localStorage.getItem("palabre-cache") ?? "null")?.msgs?.[conv ?? ""] ?? [];
          if (saved.length) setMessages((prev) => (prev.length ? prev : saved));
        } catch {}
      }
    } finally {
      syncInFlightRef.current = false;
    }
  }, [pushNotif]);

  /* premier rendu : session existante ? */
  useEffect(() => {
    void sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* battement de synchronisation (1,5 s) — suspendu si l'onglet est masqué */
  useEffect(() => {
    if (!me) return;
    const t = window.setInterval(() => {
      if (document.hidden) return;
      void sync();
    }, dataSaver ? 10000 : 2500);
    return () => window.clearInterval(t);
  }, [me?.id, sync, dataSaver]);

  /* état réseau */
  useEffect(() => {
    const up = () => setOffline(false);
    const down = () => setOffline(true);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  /* Présence moins fréquente en économie de données et respect de la confidentialité. */
  useEffect(() => {
    if (!me || me.presenceEnabled === false) return;
    const t = window.setInterval(() => {
      void fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }).catch(() => {});
    }, dataSaver ? 30000 : 12000);
    void fetch("/api/presence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }).catch(() => {});
    return () => window.clearInterval(t);
  }, [me?.id, me?.presenceEnabled, dataSaver]);

  /* changement de discussion : rechargement immédiat */
  useEffect(() => {
    activeRef.current = activeId;
    setPending((p) => p.filter((x) => x.conversationId === activeId));
    if (me) void sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  /* ------------------------------------------------------------ actions */
  const send = useCallback(
    async (payload: SendPayload) => {
      const conv = activeRef.current;
      const user = meRef.current;
      if (!conv || !user) return;
      const tempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setPending((prev) => [
        ...prev,
        {
          id: tempId,
          tempId,
          conversationId: conv,
          senderId: user.id,
          kind: payload.kind,
          body: payload.body ?? null,
          mediaUrl: payload.mediaUrl ?? null,
          mediaName: payload.mediaName ?? null,
          mediaSize: payload.mediaSize ?? null,
          durationMs: payload.durationMs ?? null,
          expiresAt: payload.expiresInHours ? new Date(Date.now() + payload.expiresInHours * 3_600_000).toISOString() : null,
          status: "sent",
          createdAt: new Date().toISOString(),
        },
      ]);
      try {
        const res = await fetchChiffre("/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversationId: conv, ...payload }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Envoi impossible.");
        const m: MessageView = data.message;
        setMessages((prev) =>
          prev.some((x) => x.id === m.id) ? prev : [...prev, m].sort(byTime),
        );
        setPending((prev) => prev.filter((x) => x.tempId !== tempId));
        void fetch("/api/typing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversationId: conv, typing: false }),
        }).catch(() => {});
        void sync();
      } catch (e) {
        setPending((prev) => prev.filter((x) => x.tempId !== tempId));
        notify((e as Error).message);
      }
    },
    [notify, sync],
  );

  const openConversation = useCallback((id: string) => {
    setTab("discussions");
    setActiveId(id);
  }, []);

  const markUnread = useCallback(async (id: string) => {
    try {
      const res = await fetch("/api/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: id, action: "unread" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Impossible de marquer la discussion comme non lue.");
      notify("Discussion marquée comme non lue.");
      void sync();
    } catch (error) {
      notify((error as Error).message);
    }
  }, [notify, sync]);

  const openContact = useCallback(
    async (p: PublicProfile) => {
      try {
        const res = await fetch("/api/contacts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profileId: p.id }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Discussion impossible.");
        openConversation(data.id);
      } catch (e) {
        notify((e as Error).message);
      }
    },
    [notify, openConversation],
  );

  const blockUser = useCallback(
    async (p: PublicProfile) => {
      try {
        const res = await fetch("/api/blocks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profileId: p.id }),
        });
        if (!res.ok) throw new Error("Blocage impossible.");
        notify(`${p.name} a été bloqué.`);
        setActiveId(null);
        setRefreshKey((k) => k + 1);
        void sync();
      } catch (e) {
        notify((e as Error).message);
      }
    },
    [notify, sync],
  );

  const unblockUser = useCallback(
    async (id: string) => {
      try {
        const res = await fetch("/api/blocks", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profileId: id }),
        });
        if (!res.ok) throw new Error("Déblocage impossible.");
        notify("Contact débloqué.");
        setRefreshKey((k) => k + 1);
        void sync();
      } catch (e) {
        notify((e as Error).message);
      }
    },
    [notify, sync],
  );

  const reportUser = useCallback(
    async (p: PublicProfile, reason: string, details: string) => {
      try {
        const res = await fetch("/api/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reportedId: p.id, reason, details }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Signalement impossible.");
        notify(data.message);
      } catch (e) {
        notify((e as Error).message);
      }
    },
    [notify],
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    localStorage.removeItem("palabre-cache");
    setMe(null);
    meRef.current = null;
    setConversations([]);
    setMessages([]);
    setPending([]);
    setActiveId(null);
    setModal(null);
    primedRef.current = false;
    seenRef.current = new Set();
    setBooted(true);
  }, []);

  /* ------------------------------------------------------------- rendu */
  if (!booted) {
    return (
      <div className="grid min-h-dvh place-items-center bg-bg">
        <div className="flex flex-col items-center gap-4 text-clay">
          <Mark size={48} animate />
          <span className="label text-faint">Palabre</span>
        </div>
      </div>
    );
  }

  if (!me) {
    return (
      <>
        <Auth
          onDone={(profile, isNew) => {
            setMe(profile);
            meRef.current = profile;
            primedRef.current = false;
            seenRef.current = new Set();
            if (isNew) {
              setWelcome(true);
              setModal("profile");
            }
            void sync();
          }}
          onDossier={() => router.push("/dossier")}
        />
        <Toast message={toast} onClose={() => setToast(null)} />
      </>
    );
  }

  const active = conversations.find((c) => c.id === activeId) ?? null;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      <Call conversationId={activeId} />
      <Notify />
      <header
        className={`h-14 shrink-0 items-center gap-3 border-b border-line bg-panel px-3 sm:px-4 ${
          activeId ? "hidden lg:flex" : "flex"
        }`}
      >
        <Brand size={30} />
        <span className="label hidden text-faint md:inline">
          Discussions chiffrées · v1
        </span>
        <div className="ml-auto flex items-center gap-1">
          <IconBtn label="Messages favoris" onClick={() => setFavoritesOpen(true)}>
            <Star size={18} />
          </IconBtn>
          <IconBtn
            label={theme === "light" ? "Passer en mode sombre" : "Passer en mode clair"}
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          >
            {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
          </IconBtn>
          <IconBtn label="Paramètres" onClick={() => setModal("settings")}>
            <SettingsIcon size={18} />
          </IconBtn>
          <button
            type="button"
            onClick={() => setModal("profile")}
            aria-label="Mon profil"
            className="ml-1 rounded-full transition-transform hover:scale-105"
          >
            <Avatar name={me.name} photoUrl={me.photoUrl} seed={me.id} size={32} />
          </button>
        </div>
      </header>

      {offline && (
        <div
          role="status"
          className="flex shrink-0 items-center justify-center gap-2 border-b border-line px-4 py-2 text-[12.5px] font-semibold"
          style={{ background: "var(--saffron)", color: "#17130F" }}
        >
          <span className="h-2 w-2 rounded-full bg-[#17130F]" />
          Connexion instable — les messages partent dès le retour du réseau
        </div>
      )}

      <div className="grid min-h-0 flex-1 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className={`min-h-0 ${activeId ? "hidden lg:block" : "block"}`}>
          <Rail
            me={me}
            tab={tab}
            setTab={setTab}
            conversations={trier(conversations, prefs, activeId)}
            activeId={activeId}
            onSelect={openConversation}
            onMarkUnread={(id) => void markUnread(id)}
            onOpenContact={(p) => void openContact(p)}
            onNewGroup={() => setModal("new-group")}
            blocked={blocked}
            onUnblock={(id) => void unblockUser(id)}
            refreshKey={refreshKey}
          />
        </div>
        <div className={`min-h-0 ${activeId ? "block" : "hidden lg:block"}`}>
          <Thread
            me={me}
            conversation={active}
            messages={messages}
            pending={pending.filter((p) => p.conversationId === activeId)}
            onSend={(p) => void send(p)}
            onBack={() => setActiveId(null)}
            notify={notify}
            onBlock={(p) => void blockUser(p)}
            onReport={(p, r, d) => void reportUser(p, r, d)}
            onOpenProfile={() => setModal("profile")}
            onRefresh={() => void sync()}
          />
        </div>
      </div>

      {!activeId && <Statuts me={me.id} notify={notify} />}
      {favoritesOpen && <Favorites onClose={() => setFavoritesOpen(false)} onOpen={(id) => { setFavoritesOpen(false); openConversation(id); }} />}\n      {vaultOpen && <PrivateVault profileId={me.id} onClose={() => setVaultOpen(false)} />}
      <Options me={me.id} conversation={conversations.find((c) => c.id === activeId) ?? null} prefs={prefs} setPrefs={setPrefs} notify={notify} />

      {modal === "new-group" && (
        <NewGroupModal
          me={me}
          notify={notify}
          onClose={() => setModal(null)}
          onCreated={(id) => {
            setModal(null);
            openConversation(id);
            void sync();
          }}
        />
      )}

      {modal === "profile" && (
        <ProfileModal
          me={me}
          welcome={welcome}
          notify={notify}
          onClose={() => {
            setModal(null);
            setWelcome(false);
          }}
          onSave={(patch) => {
            const next = { ...me, ...patch };
            setMe(next);
            meRef.current = next;
            setRefreshKey((k) => k + 1);
            notify("Profil mis à jour.");
            void sync();
          }}
        />
      )}

      {modal === "settings" && (
        <SettingsModal
          me={me}
          theme={theme}
          setTheme={setTheme}
          blocked={blocked}
          onUnblock={(id) => void unblockUser(id)}
          onLogout={() => void logout()}
          onClose={() => setModal(null)}
          onDossier={() => router.push("/dossier")}
          notify={notify}
        />
      )}

      <Toast message={toast} onClose={() => setToast(null)} />
    </div>
  );
}
