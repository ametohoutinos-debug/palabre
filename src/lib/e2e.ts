// Chiffrement de bout en bout des discussions à deux (ECDH P-256 + AES-GCM).
// La clé privée reste sur l'appareil et ne peut pas en être exportée.
const PREFIXE = "e2e1:";
const b64 = (b: ArrayBuffer | Uint8Array) => {
  const u = new Uint8Array(b);
  let s = "";
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
};
const octets = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

type Paire = { prive: CryptoKey; publique: string };

function base<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((ok, ko) => {
    const open = indexedDB.open("palabre-cles", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("cles");
    open.onerror = () => ko(open.error);
    open.onsuccess = () => {
      const req = fn(open.result.transaction("cles", mode).objectStore("cles"));
      req.onsuccess = () => ok(req.result);
      req.onerror = () => ko(req.error);
    };
  });
}

const publiees = new Set<string>();
const creations = new Map<string, Promise<Paire>>();

function maPaire(moi: string) {
  let p = creations.get(moi);
  if (!p) {
    p = (async () => {
      let paire = await base<Paire | undefined>("readonly", (s) => s.get(moi));
      if (!paire) {
        const k = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"]);
        paire = { prive: k.privateKey, publique: b64(await crypto.subtle.exportKey("raw", k.publicKey)) };
        await base("readwrite", (s) => s.put(paire, moi));
      }
      return paire;
    })();
    creations.set(moi, p);
  }
  return p;
}

export async function publierCle(moi: string) {
  if (publiees.has(moi)) return;
  const { publique } = await maPaire(moi);
  const res = await fetch("/api/keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ publicKey: publique }) });
  if (res.ok) publiees.add(moi);
}

type Infos = { me: string; type: string; membres: { id: string; publicKey: string | null }[] };

/** null = groupe (non chiffré). Les clés sont relues à chaque fois pour suivre les changements. */
async function contexte(conv: string) {
  const res = await fetch(`/api/keys?conversation=${conv}`);
  if (!res.ok) throw new Error("Clés indisponibles");
  const infos: Infos = await res.json();
  if (infos.type !== "private") return null;
  await publierCle(infos.me);
  const moi = await maPaire(infos.me);
  const autre = infos.membres.find((m) => m.id !== infos.me)?.publicKey;
  if (!autre) return { cle: null, codes: "" };
  const pub = await crypto.subtle.importKey("raw", octets(autre), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const cle = await crypto.subtle.deriveKey({ name: "ECDH", public: pub }, moi.prive, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode([moi.publique, autre].sort().join()));
  const codes = Array.from(new Uint8Array(h).slice(0, 10), (x) => String(x).padStart(3, "0")).join(" ");
  return { cle, codes };
}

export const codeSecurite = async (conv: string) => (await contexte(conv))?.codes ?? "";

async function chiffrer(cle: CryptoKey, texte: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cle, new TextEncoder().encode(texte));
  return `${PREFIXE}${b64(iv)}.${b64(c)}`;
}

async function dechiffrer(cle: CryptoKey | null, v: string | null) {
  if (!v?.startsWith(PREFIXE)) return v;
  try {
    const [iv, c] = v.slice(PREFIXE.length).split(".");
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: octets(iv) }, cle!, octets(c)));
  } catch {
    return "Message illisible sur cet appareil";
  }
}

type M = { conversationId?: string; body: string | null; mediaUrl?: string | null };

/** Remplace fetch pour /api/messages et /api/sync : chiffre à l'aller, déchiffre au retour. */
export async function fetchChiffre(url: string, init?: RequestInit): Promise<Response> {
  let corps = init?.body;
  if (url.startsWith("/api/messages") && typeof corps === "string") {
    const b = JSON.parse(corps);
    const ctx = await contexte(b.conversationId);
    if (ctx) {
      if (!ctx.cle) return Response.json({ error: "Votre contact doit ouvrir Palabre une fois avant de recevoir des messages chiffrés." }, { status: 409 });
      if (b.body) b.body = await chiffrer(ctx.cle, b.body);
      if (b.mediaUrl) b.mediaUrl = await chiffrer(ctx.cle, b.mediaUrl);
      corps = JSON.stringify(b);
    }
  }
  const res = await fetch(url, { ...init, body: corps });
  if (!res.ok) return res;
  const data = await res.json();
  if (data.me?.id) await publierCle(data.me.id);
  const cles = new Map<string, Promise<CryptoKey | null>>();
  const cle = (id: string) => {
    if (!cles.has(id)) cles.set(id, contexte(id).then((c) => c?.cle ?? null).catch(() => null));
    return cles.get(id)!;
  };
  const ouvrir = async (m: M, id: string) => {
    if (m.body?.startsWith(PREFIXE)) m.body = await dechiffrer(await cle(id), m.body);
    if (m.mediaUrl?.startsWith(PREFIXE)) m.mediaUrl = await dechiffrer(await cle(id), m.mediaUrl);
  };
  if (data.message) await ouvrir(data.message, data.message.conversationId);
  for (const m of data.messages ?? []) await ouvrir(m, m.conversationId);
  for (const c of data.conversations ?? []) if (c.lastMessage) await ouvrir(c.lastMessage, c.id);
  return Response.json(data, { status: res.status });
}
