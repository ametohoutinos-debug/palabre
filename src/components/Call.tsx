"use client";

import { useEffect, useRef, useState } from "react";
import { codeSecurite } from "@/lib/e2e";

type Etat = { conv: string; video: boolean; phase: "entrant" | "sortant" | "encours"; offre?: string };

const envoyer = (conversationId: string, data: object) =>
  fetch("/api/call", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId, data }) });

export function Call({ conversationId }: { conversationId: string | null }) {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [info, setInfo] = useState("");
  const pc = useRef<RTCPeerConnection | null>(null);
  const flux = useRef<MediaStream | null>(null);
  const courant = useRef<Etat | null>(null);
  const local = useRef<HTMLVideoElement>(null);
  const distant = useRef<HTMLVideoElement>(null);
  courant.current = etat;

  const fermer = () => {
    pc.current?.close();
    pc.current = null;
    flux.current?.getTracks().forEach((t) => t.stop());
    flux.current = null;
    courant.current = null;
    setEtat(null);
  };

  const raccrocher = () => {
    if (courant.current) void envoyer(courant.current.conv, { type: "fin" });
    fermer();
  };

  async function preparer(video: boolean) {
    flux.current = await navigator.mediaDevices.getUserMedia({ audio: true, video });
    const c = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    flux.current.getTracks().forEach((t) => c.addTrack(t, flux.current!));
    c.ontrack = (e) => {
      if (distant.current) distant.current.srcObject = e.streams[0];
    };
    c.onconnectionstatechange = () => {
      if (c.connectionState === "failed") {
        setInfo("La connexion a échoué sur ce réseau.");
        raccrocher();
      }
    };
    if (local.current) local.current.srcObject = flux.current;
    pc.current = c;
    return c;
  }

  // Attend les adresses réseau (5 s au plus) avant d'envoyer la description.
  const complet = (c: RTCPeerConnection) =>
    new Promise<void>((ok) => {
      if (c.iceGatheringState === "complete") return ok();
      c.onicegatheringstatechange = () => c.iceGatheringState === "complete" && ok();
      setTimeout(ok, 5000);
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
      if (!res.ok) throw new Error((await res.json()).error);
    } catch (e) {
      setInfo((e as Error).message || "Micro ou caméra refusé.");
      fermer();
    }
  }

  async function repondre() {
    const a: Etat = courant.current!;
    setEtat({ ...a, phase: "encours" });
    try {
      const c = await preparer(a.video);
      await c.setRemoteDescription({ type: "offer", sdp: a.offre! });
      await c.setLocalDescription(await c.createAnswer());
      await complet(c);
      await envoyer(a.conv, { type: "answer", sdp: c.localDescription!.sdp });
    } catch {
      setInfo("Micro ou caméra refusé.");
      raccrocher();
    }
  }

  useEffect(() => {
    const t = setInterval(async () => {
      const res = await fetch("/api/call").catch(() => null);
      if (!res?.ok) return;
      for (const { conversationId: conv, data } of (await res.json()).signals) {
        const a = courant.current;
        if (data.type === "offer" && !a) {
          courant.current = { conv, video: data.video, phase: "entrant", offre: data.sdp };
          setEtat(courant.current);
        } else if (data.type === "answer" && a?.conv === conv && pc.current) {
          await pc.current.setRemoteDescription({ type: "answer", sdp: data.sdp });
          setEtat({ ...(a as Etat), phase: "encours" });
        } else if (data.type === "fin" && a?.conv === conv) fermer();
      }
    }, 2000);
    return () => {
      clearInterval(t);
      pc.current?.close();
      flux.current?.getTracks().forEach((x) => x.stop());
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
      <video ref={distant} autoPlay playsInline className={etat.video ? "max-h-[60dvh] w-full max-w-xl" : "h-0 w-0"} />
      <video ref={local} autoPlay playsInline muted className={etat.video ? "w-32 rounded-lg" : "h-0 w-0"} />
      <div className="flex gap-4">
        {etat.phase === "entrant" && <button onClick={() => void repondre()} className={`${bouton} bg-green-600`}>Répondre</button>}
        <button onClick={raccrocher} className={`${bouton} bg-red-600`}>Raccrocher</button>
      </div>
    </div>
  );
}
