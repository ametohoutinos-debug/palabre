import { readAsDataURL } from "./media";

/** Réduit une vidéo (15 premières secondes) pour qu'elle pèse moins de 1 Mo. */
export async function preparerVideo(file: File): Promise<string> {
  if (file.size <= 1_000_000) return readAsDataURL(file);
  const v = document.createElement("video");
  v.src = URL.createObjectURL(file);
  v.playsInline = true;
  await new Promise((ok, ko) => { v.onloadedmetadata = ok; v.onerror = ko; });
  const c = document.createElement("canvas");
  const r = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight));
  c.width = Math.round(v.videoWidth * r);
  c.height = Math.round(v.videoHeight * r);
  const audio = new AudioContext();
  const sortie = audio.createMediaStreamDestination();
  audio.createMediaElementSource(v).connect(sortie);
  const flux = new MediaStream([...c.captureStream(24).getVideoTracks(), ...sortie.stream.getAudioTracks()]);
  const rec = new MediaRecorder(flux, { videoBitsPerSecond: 350_000, audioBitsPerSecond: 32_000 });
  const morceaux: Blob[] = [];
  rec.ondataavailable = (e) => morceaux.push(e.data);
  const fini = new Promise((ok) => (rec.onstop = ok));
  await audio.resume();
  await v.play();
  rec.start();
  const dessin = window.setInterval(() => {
    c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
    if (v.ended || v.currentTime >= 15) {
      window.clearInterval(dessin);
      v.pause();
      rec.stop();
    }
  }, 40);
  await fini;
  URL.revokeObjectURL(v.src);
  void audio.close();
  const blob = new Blob(morceaux, { type: rec.mimeType.split(";")[0] || "video/webm" });
  if (blob.size > 1_000_000) throw new Error("Vidéo encore trop lourde. Choisissez-en une plus courte.");
  return readAsDataURL(new File([blob], "video", { type: blob.type }));
}
