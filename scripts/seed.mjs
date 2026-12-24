/**
 * Jeu de démonstration Palabre : profils, discussions privées, groupes,
 * messages (texte, photo, document CSV, message vocal WAV généré).
 * Idempotent : tronque puis réinsère.
 */
import { config } from "dotenv";
config();

import pg from "pg";

const { Client } = pg;
const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const q = (text, params) => client.query(text, params);

/* ------------------------------------------------- médias synthétiques */
function wavDataUrl(seconds = 1.4, freq = 392) {
  const rate = 8000;
  const n = Math.round(rate * seconds);
  const bytes = Buffer.alloc(44 + n);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(36 + n, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate, 28);
  bytes.writeUInt16LE(1, 32);
  bytes.writeUInt16LE(8, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const env = Math.min(1, t * 8) * Math.min(1, (seconds - t) * 6);
    const v =
      Math.sin(2 * Math.PI * freq * t) * 0.45 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.18;
    bytes[44 + i] = Math.max(0, Math.min(255, Math.round(128 + v * env * 110)));
  }
  return `data:audio/wav;base64,${bytes.toString("base64")}`;
}

function csvDataUrl() {
  const csv =
    "ref;article;quantite;pu_eur;total_eur\n" +
    "CT-014;Pagne wax indigo;12;9.50;144.00\n" +
    "CT-021;Bazin riche ecru;8;14.00;112.00\n" +
    "CT-033;Fil coton naturel;40;1.20;48.00\n" +
    "TOTAL;;; ; ;304.00\n";
  return `data:text/csv;base64,${Buffer.from(csv, "utf8").toString("base64")}`;
}

const VOICE = wavDataUrl();
const DOC = csvDataUrl();

/* --------------------------------------------------------------- purge */
await client.query(
  `TRUNCATE sessions, presence, phone_codes, push_tokens, reports, blocks,
            messages, conversation_members, conversations, profiles
   RESTART IDENTITY CASCADE`,
);

/* -------------------------------------------------------------- profils */
const profiles = [
  ["221776451208", "Awa Diop", "Disponible"],
  ["221786543210", "Aïssatou Diop", "À l'atelier"],
  ["221763214567", "Moussa Traoré", "Indisponible"],
  ["221779876543", "Fatou Ndiaye", "Toujours joignable"],
  ["221701122334", "Karim Bensalem", "Sur la route"],
  ["221784455667", "Leïla Haddad", "Ne pas déranger"],
];

const ids = {};
for (const [phone, name, about] of profiles) {
  const { rows } = await q(
    `INSERT INTO profiles (phone, name, about) VALUES ($1, $2, $3) RETURNING id`,
    [phone, name, about],
  );
  ids[name] = rows[0].id;
}
const AWa = ids["Awa Diop"];

/* --------------------------------------------------- helpers d'écriture */
const now = Date.now();
const ago = (minutes) => new Date(now - minutes * 60_000);

async function conversation(type, title, members) {
  const { rows } = await q(
    `INSERT INTO conversations (type, title, created_by) VALUES ($1, $2, $3) RETURNING id`,
    [type, title, AWa],
  );
  const id = rows[0].id;
  for (const [name, role] of members) {
    await q(
      `INSERT INTO conversation_members (conversation_id, profile_id, role, last_read_at)
       VALUES ($1, $2, $3, now())`,
      [id, ids[name], role],
    );
  }
  return id;
}

async function msg(conv, sender, body, minutes, extra = {}) {
  const {
    kind = "text",
    status = "read",
    mediaUrl = null,
    mediaName = null,
    mediaSize = null,
    durationMs = null,
  } = extra;
  await q(
    `INSERT INTO messages
       (conversation_id, sender_id, kind, body, media_url, media_name, media_size,
        duration_ms, status, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      conv,
      ids[sender],
      kind,
      body,
      mediaUrl,
      mediaName,
      mediaSize,
      durationMs,
      status,
      ago(minutes),
    ],
  );
}

/* ------------------------------------------- discussion privée 1 : Awa/Aïssatou */
const d1 = await conversation(
  "private",
  null,
  [
    ["Awa Diop", "admin"],
    ["Aïssatou Diop", "member"],
  ],
);
await msg(d1, "Aïssatou Diop", "Salut Awa, tu as bien reçu les tissus ?", 1180);
await msg(d1, "Awa Diop", "Oui, ils sont arrivés ce matin. La qualité est là.", 1174);
await msg(d1, "Aïssatou Diop", "L'étal du marché est prêt pour demain.", 1170, {
  kind: "image",
  mediaUrl: "images/photo-marche.jpg",
});
await msg(d1, "Awa Diop", "Superbe. Je passe vers 16 h avec le camion.", 1160);
await msg(d1, "Aïssatou Diop", "Bon de commande à faire valider :", 45, {
  kind: "document",
  mediaUrl: DOC,
  mediaName: "bon-de-commande-coton.csv",
  mediaSize: Buffer.from(DOC, "utf8").length,
});
await msg(d1, "Aïssatou Diop", "Dis-moi si les quantités te conviennent.", 12, {
  kind: "voice",
  mediaUrl: VOICE,
  durationMs: 1400,
});
// dernière lecture d'Awa : avant les deux derniers messages → 2 non lus
await q(`UPDATE conversation_members SET last_read_at = $2 WHERE conversation_id = $1 AND profile_id = $3`, [
  d1,
  ago(40),
  AWa,
]);

/* ------------------------------------------- discussion privée 2 : Awa/Moussa */
const d2 = await conversation("private", null, [
  ["Awa Diop", "admin"],
  ["Moussa Traoré", "member"],
]);
await msg(d2, "Awa Diop", "Moussa, le virement est bien passé ?", 300);
await msg(d2, "Moussa Traoré", "La banque était fermée, demain matin.", 290);
await msg(d2, "Awa Diop", "D'accord, je te relance jeudi.", 285);

/* ------------------------------------------- discussion privée 3 : Awa/Fatou */
const d3 = await conversation("private", null, [
  ["Awa Diop", "admin"],
  ["Fatou Ndiaye", "member"],
]);
await msg(d3, "Fatou Ndiaye", "Tu viens à la cérémonie samedi ?", 1500);
await msg(d3, "Awa Diop", "Oui, avec mes sœurs. On part à 17 h.", 1490);
await msg(d3, "Fatou Ndiaye", "Parfait, je garde une place.", 1480);
await msg(d3, "Fatou Ndiaye", "Le coucher de soleil sur la plage était comme ça hier :", 95, {
  kind: "image",
  mediaUrl: "images/photo-pirogues.jpg",
});

/* -------------------------------------------------- groupe : Atelier Coton */
const g1 = await conversation("group", "Atelier Coton", [
  ["Awa Diop", "admin"],
  ["Aïssatou Diop", "member"],
  ["Fatou Ndiaye", "member"],
  ["Karim Bensalem", "member"],
]);
await msg(g1, "Aïssatou Diop", "Réunion demain 9 h à l'atelier, tout le monde ?", 620);
await msg(g1, "Karim Bensalem", "Je peux apporter la machine à coudre.", 610);
await msg(g1, "Fatou Ndiaye", "", 605, {
  kind: "voice",
  mediaUrl: VOICE,
  durationMs: 1400,
});
await msg(g1, "Awa Diop", "Noté, à demain. Pensez aux bons de commande.", 600);

/* -------------------------------------------------- groupe : Famille Diamé */
const g2 = await conversation("group", "Famille Diamé", [
  ["Awa Diop", "admin"],
  ["Moussa Traoré", "member"],
  ["Leïla Haddad", "member"],
]);
await msg(g2, "Leïla Haddad", "Le repas est prêt pour 20 h.", 210);
await msg(g2, "Moussa Traoré", "J'arrive à 19 h 45 avec le pain.", 200);

const { rows: counts } = await q(
  `SELECT (SELECT count(*) FROM profiles) p,
          (SELECT count(*) FROM conversations) c,
          (SELECT count(*) FROM messages) m`,
);
console.log("Seed terminé :", counts[0]);
await client.end();
