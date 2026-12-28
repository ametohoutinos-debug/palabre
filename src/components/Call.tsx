"use client";

import { useEffect, useRef, useState } from "react";
import { codeSecurite } from "@/lib/e2e";

type Etat = { conv: string; video: boolean; phase: "entrant" | "sortant" | "encours"; offre?: string };

const envoyer = (conversationId: string, data: object) =>
  fetch("/api/call", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId, data }) });

/**
 * Metered : l'API key d'un credential TURN est limitée à ce credential
 * et peut être utilisée côté client. Ne jamais mettre la Secret Key Metered ici.
 * Variables Render : NEXT_PUBLIC_METERED_DOMAIN (ex. monapp.metered.live)
 * et NEXT_PUBLIC_METERED_TURN_API_KEY (API key du credential).
 */
async function serveursIce(): Promise<RTCIceServer[]> {
  const domaine = process.env.NEXT_PUBLIC_METERED_DOMAIN?.trim();
  const apiKey = process.env.NEXT_PUBLIC_METERED_TURN_API_KEY?.trim();

  if (domaine && apiKey) {
    const host = domaine.replace(/^https?:[/][/]/, "").replace(/[/]$/, "");
    const res = await fetch(
      `https://${host}/api/v1/turn/credentials?apiKey=${encodeURIComponent(apiKey)}`,
      { cache: "no-store" }
    );
    if (!res.ok) throw new Error("Impossible de récupérer les serveurs TURN Metered.");
    const iceServers = await res.json();
    if (!Array.isArray(iceServers) || iceServers.length === 0) {
      throw new Error("Metered n'a renvoyé aucun serveur ICE.");
    }
    return iceServers as RTCIceServer[];
  }

  // Compatibilité avec l'ancienne configuration TURN statique.
  const serveurs: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
  const urls = process.env.NEXT_PUBLIC_TURN_URL?.split(",").map((url) => url.trim()).filter(Boolean) ?? [];
  const username = process.env.NEXT_PUBLIC_TURN_USERNAME;
  const credential = process.env.NEXT_PUBLIC_TURN_CREDENTIAL;
  if (urls.length && username && credential) serveurs.push({ urls, username, credential });
  return serveurs;
}

export function Call({ conversationId }: { conversationId: string | null }) {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [info, setInfo] = useState("");
  const pc = useRef<RTCPeerConnection | null>(null);
  const flux = useRef<MediaStream | null>(null);
  const courant = useRef<Etat | null>(null);
  const local = useRef<HTMLVideoElement>(null);
  const distant = useRef<HTMLVideoElement>(null);
  const delaiDeconnexion = useRef<ReturnType<typeof setTimeout> | null>(null);
  courant.current = etat;

  const fermer = () => {
    if (delaiDeconnexion.current) clearTimeout(delaiDeconnexion.current);
    delaiDeconnexion.current = null;
    if (distant.current) distant.current.srcObject = null;
    if (local.current) local.current.srcObject = null;
    pc.current?.close();
    pc.current = null;
    flux.current?.getTracks().forEach((track) => track.stop());
    flux.current = null;
    courant.current = null;
    setEtat(null);
  };

  const raccrocher = () => {
    if (courant.current) void envoyer(courant.current.conv, { type: "fin" }).catch(() => undefined);
    fermer();
  };

  async function preparer(video: boolean) {
    const media = await navigator.mediaDevices.getUserMedia({ audio: true, video });
    flux.current = media;
    const c = new RTCPeerConnection({ iceServers: await serveursIce() });
    media.getTracks().forEach((track) => c.addTrack(track, media));
    c.ontrack = (event) => {
      if (distant.current && event.streams[0]) {
        distant.current.srcObject = event.streams[0];
        void distant.current.play().catch(() => setInfo("Touchez la vidéo pour activer le son."));
      }
    };
    c.oniceconnectionstatechange = () => {
      if (c.iceConnectionState === "connected" || c.iceConnectionState === "completed") {
        if (delaiDeconnexion.current) clearTimeout(delaiDeconnexion.current);
        delaiDeconnexion.current = null;
        setInfo("");
      } else if (c.iceConnectionState === "disconnected") {
        if (delaiDeconnexion.current) clearTimeout(delaiDeconnexion.current);
        delaiDeconnexion.current = setTimeout(() => {
          if (pc.current === c && c.iceConnectionState === "disconnected") {
            setInfo("La connexion a été interrompue.");
            raccrocher();
          }
        }, 10000);
      } else if (c.iceConnectionState === "failed") {
        setInfo("Connexion impossible. Vérifiez le réseau ou la configuration TURN.");
        raccrocher();
      }
    };
    c.onconnectionstatechange = () => {
      if (c.connectionState === "failed") {
        setInfo("La connexion a échoué sur ce réseau.");
        raccrocher();
      }
    };
    if (local.current) {
      local.current.srcObject = media;
      void local.current.play().catch(() => undefined);
    }
    pc.current = c;
    return c;
  }

  // Attend les adresses réseau (5 s au plus) avant d'envoyer la description.
  const complet = (c: RTCPeerConnection) =>
    new Promise<void>((resolve) => {
      if (c.iceGatheringState === "complete") return resolve();
      const timeout = setTimeout(() => {
        c.removeEventListener("icegatheringstatechange", verifier);
        resolve();
      }, 5000);
      const verifier = () => {
        if (c.iceGatheringState === "complete") {
          clearTimeout(timeout);
          c.removeEventListener("icegatheringstatechange", verifier);
          resolve();
        }
      };
      c.addEventListener("icegatheringstatechange", verifier);
    });

  async function appeler(video: boolean) {
    if (!conversationId) return;
    setInfo("");
    setEtat({ conv: conversationId, video, phase: "sortant" });
    try {
      const c = await preparer(video);
      await c.setLocalDescription(await c.createOffer());
      await complet(c);
      const res = await envoyer(conversationId, { type: "offer", sdp: c.localDescription!.sdp, video });
      if (!res.ok) throw new Error((await res.json()).error || "Impossible de lancer l'appel.");
    } catch (e) {
      setInfo((e as Error).message || "Micro ou caméra refusé.");
      fermer();
    }
  }

  async function repondre() {
    const a: Etat | null = courant.current;
    if (!a?.offre) return;
    setEtat({ ...a, phase: "encours" });
    try {
      const c = await preparer(a.video);
      await c.setRemoteDescription({ type: "offer", sdp: a.offre });
      await c.setLocalDescription(await c.createAnswer());
      await complet(c);
      const res = await envoyer(a.conv, { type: "answer", sdp: c.localDescription!.sdp });
      if (!res.ok) throw new Error("La réponse à l'appel n'a pas pu être envoyée.");
    } catch (e) {
      setInfo((e as Error).message || "Micro ou caméra refusé.");
      raccrocher();
    }
  }

  useEffect(() => {
    let actif = true;
    const t = setInterval(async () => {
      const res = await fetch("/api/call").catch(() => null);
      if (!actif || !res?.ok) return;
      const payload = await res.json().catch(() => null);
      if (!actif || !Array.isArray(payload?.signals)) return;
      for (const { conversationId: conv, data } of payload.signals) {
        if (!actif || !data || typeof conv !== "string") continue;
        const a = courant.current;
        if (data.type === "offer" && !a && typeof data.sdp === "string") {
          courant.current = { conv, video: Boolean(data.video), phase: "entrant", offre: data.sdp };
          setEtat(courant.current);
        } else if (data.type === "answer" && a && a.conv === conv && pc.current && typeof data.sdp === "string") {
          try {
            await pc.current.setRemoteDescription({ type: "answer", sdp: data.sdp });
            if (actif) setEtat({ ...a, phase: "encours" });
          } catch {
            setInfo("La réponse à l'appel est invalide.");
            raccrocher();
          }
        } else if (data.type === "fin" && a?.conv === conv) fermer();
      }
    }, 2000);
    return () => {
      actif = false;
      clearInterval(t);
      if (delaiDeconnexion.current) clearTimeout(delaiDeconnexion.current);
      pc.current?.close();
      flux.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const bouton = "rounded-full px-4 py-2 text-sm font-semibold text-white";

  if (!etat)
    return (
      <div className="fixed right-3 top-20 z-40 flex flex-col items-end gap-2">
        {conversationId && (
          <div className="flex gap-2">
            <button onClick={() => void appeler(false)} className={`${bouton} bg-clay`}>Appel</button>
            <button onClick={() => void appeler(true)} className={`${bouton} bg-clay`}>Vidéo</button>
            <button
              onClick={async () => {
                const c = await codeSecurite(conversationId).catch(() => "");
                setInfo(c ? `Code de sécurité : ${c}. Comparez-le de vive voix avec votre contact.` : "Pas de chiffrement de bout en bout ici.");
                setTimeout(() => setInfo(""), 30000);
              }}
              className={`${bouton} bg-clay`}
            >
              Sécurité
            </button>
          </div>
        )}
        {info && <p role="alert" className="rounded-lg bg-black/80 px-3 py-2 text-sm text-white">{info}</p>}
      </div>
    );

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/95 p-4 text-white">
      <p>{etat.phase === "entrant" ? `Appel ${etat.video ? "vidéo" : "audio"} entrant` : etat.phase === "sortant" ? "Appel en cours…" : "En communication"}</p>
      {info && <p role="status" className="text-center text-sm text-white/80">{info}</p>}
      <video ref={distant} autoPlay playsInline className={etat.video ? "max-h-[60dvh] w-full max-w-xl" : "h-0 w-0"} />
      <video ref={local} autoPlay playsInline muted className={etat.video ? "w-32 rounded-lg" : "h-0 w-0"} />
      <div className="flex gap-4">
        {etat.phase === "entrant" && <button onClick={() => void repondre()} className={`${bouton} bg-green-600`}>Répondre</button>}
        <button onClick={raccrocher} className={`${bouton} bg-red-600`}>Raccrocher</button>
      </div>
    </div>
  );
}
