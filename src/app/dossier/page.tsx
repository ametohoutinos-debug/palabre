import type { Metadata } from "next";
import Link from "next/link";
import { Brand, Mark } from "@/components/Logo";

export const metadata: Metadata = {
  title: "Dossier technique — Palabre",
  description:
    "Architecture, schéma de base de données, sécurité et méthode de développement de Palabre (Flutter + Supabase).",
};

/* ------------------------------------------------------------------ données */
const TABLES: { name: string; x: number; y: number; rows: string[] }[] = [
  {
    name: "profiles",
    x: 24,
    y: 36,
    rows: [
      "id            uuid  PK",
      "phone         text  UNIQUE",
      "name          text",
      "about         text",
      "photo_url     text",
      "created_at    timestamptz",
    ],
  },
  {
    name: "phone_codes",
    x: 24,
    y: 214,
    rows: [
      "phone         text  PK",
      "code          char(6)",
      "expires_at    timestamptz",
      "attempts      int",
      "created_at    timestamptz",
    ],
  },
  {
    name: "sessions",
    x: 24,
    y: 374,
    rows: [
      "token         text  PK",
      "profile_id    uuid  FK",
      "expires_at    timestamptz",
      "created_at    timestamptz",
    ],
  },
  {
    name: "conversations",
    x: 300,
    y: 36,
    rows: [
      "id            uuid  PK",
      "type          text  (private|group)",
      "title         text",
      "photo_url     text",
      "created_by    uuid  FK",
      "created_at    timestamptz",
    ],
  },
  {
    name: "conversation_members",
    x: 300,
    y: 214,
    rows: [
      "conversation_id  uuid  PK/FK",
      "profile_id       uuid  PK/FK",
      "role             text  (admin|member)",
      "last_read_at     timestamptz",
      "joined_at        timestamptz",
    ],
  },
  {
    name: "messages",
    x: 300,
    y: 392,
    rows: [
      "id               uuid  PK",
      "conversation_id  uuid  FK  idx",
      "sender_id        uuid  FK",
      "kind             text  (text|image|document|voice)",
      "body             text",
      "media_url        text",
      "media_name       text",
      "media_size / duration_ms  int",
      "status           text  (sent|delivered|read)",
    ],
  },
  {
    name: "blocks",
    x: 600,
    y: 36,
    rows: ["blocker_id   uuid  PK/FK", "blocked_id   uuid  PK/FK", "created_at   timestamptz"],
  },
  {
    name: "reports",
    x: 600,
    y: 164,
    rows: [
      "id           uuid  PK",
      "reporter_id  uuid  FK",
      "reported_id  uuid",
      "reason       text",
      "details      text",
      "created_at   timestamptz",
    ],
  },
  {
    name: "push_tokens",
    x: 600,
    y: 344,
    rows: [
      "id           uuid  PK",
      "profile_id   uuid  FK",
      "token        text",
      "platform     text",
      "created_at   timestamptz",
    ],
  },
  {
    name: "presence",
    x: 600,
    y: 506,
    rows: [
      "profile_id   uuid  PK",
      "heartbeat_at timestamptz",
      "typing_conversation_id  uuid",
      "typing_until timestamptz",
    ],
  },
];

const boxH = (rows: number) => 26 + rows * 18 + 8;

function Code({ title, children }: { title: string; children: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      <div className="flex items-center justify-between border-b border-line bg-bg2 px-4 py-2">
        <span className="label text-faint">{title}</span>
        <span className="label text-clay">SQL</span>
      </div>
      <pre
        className="scroll-slim overflow-x-auto px-4 py-4 font-mono text-[12.5px] leading-[1.7]"
        style={{ background: "#14110D", color: "#E7DCCB" }}
      >
        <code>{children}</code>
      </pre>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-4 border-b border-line py-3 last:border-0">
      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-clay font-mono text-[11px] font-semibold text-white">
        {n}
      </span>
      <span className="text-[14.5px] leading-relaxed text-ink">{children}</span>
    </li>
  );
}

function Section({
  id,
  n,
  title,
  lead,
  children,
}: {
  id: string;
  n: string;
  title: string;
  lead: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24">
      <div className="flex items-baseline gap-4">
        <span className="font-mono text-[13px] text-clay">{n}</span>
        <h2 className="font-display text-[clamp(1.7rem,3.5vw,2.4rem)] font-semibold leading-tight tracking-[-0.02em]">
          {title}
        </h2>
      </div>
      <p className="mt-3 max-w-2xl text-[15.5px] leading-relaxed text-muted">
        {lead}
      </p>
      <div className="mt-7">{children}</div>
    </section>
  );
}

export default function DossierPage() {
  const links = [
    ["architecture", "Architecture"],
    ["schema", "Schéma de la base"],
    ["securite", "Sécurité"],
    ["temps-reel", "Temps réel & push"],
    ["methode", "Méthode & tests"],
    ["demo", "Cette démonstration"],
  ];

  return (
    <div className="grain relative min-h-dvh bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-panel/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-5">
          <Brand size={30} />
          <span className="label hidden text-faint sm:inline">Dossier technique</span>
          <Link
            href="/"
            className="ml-auto inline-flex items-center gap-2 rounded-full bg-clay px-4 py-2 text-[13px] font-semibold text-white hover:bg-claydeep"
          >
            Ouvrir l'application →
          </Link>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-12 lg:grid-cols-[190px_minmax(0,1fr)]">
        <nav className="hidden lg:block">
          <div className="sticky top-24">
            <p className="label mb-3 text-faint">Sommaire</p>
            <ul className="space-y-1 border-l border-line pl-4">
              {links.map(([id, label], i) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="block py-1.5 text-[13.5px] text-muted transition-colors hover:text-clay"
                  >
                    <span className="mr-2 font-mono text-[11px] text-faint">
                      0{i + 1}
                    </span>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
            <div className="mt-8 rounded-2xl border border-line bg-panel p-4">
              <span className="text-clay">
                <Mark size={26} />
              </span>
              <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                Document de référence pour l'équipe : à relire avant chaque
                lot livré.
              </p>
            </div>
          </div>
        </nav>

        <main className="min-w-0 space-y-20">
          {/* -------------------------------------------------- bandeau */}
          <div className="relative overflow-hidden rounded-3xl border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="images/email-fond.jpg"
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(105deg, rgba(23,19,15,0.92) 0%, rgba(23,19,15,0.78) 48%, rgba(23,19,15,0.35) 100%)",
              }}
            />
            <div className="relative px-6 py-10 sm:px-10 sm:py-14">
              <p className="label text-saffron">
                Architecture · schéma · sécurité · méthode
              </p>
              <h1 className="mt-4 max-w-2xl font-display text-[clamp(2.1rem,5vw,3.2rem)] font-semibold leading-[1.02] tracking-[-0.02em] text-[#F6EFE4]">
                Dossier technique de Palabre
              </h1>
              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[#D9CEBE]">
                Référence unique de l'équipe avant chaque lot livré :
                l'architecture Flutter + Supabase, le schéma PostgreSQL, les
                policies de sécurité, le temps réel et les scénarios de test des
                huit fonctionnalités de la version 1.
              </p>
              <div className="mt-7 flex flex-wrap gap-2">
                {[
                  "Flutter 3 · Android & iOS",
                  "Supabase · Auth, Postgres, Realtime, Storage",
                  "Firebase Cloud Messaging",
                  "PostgreSQL 16 · RLS",
                ].map((t) => (
                  <span
                    key={t}
                    className="rounded-full border border-white/25 px-3.5 py-1.5 font-mono text-[11.5px] text-[#EFE6D8]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* -------------------------------------------------- 01 */}
          <Section
            id="architecture"
            n="01"
            title="Architecture"
            lead="Une application Flutter (Android / iOS) parle uniquement à Supabase. Aucun serveur applicatif maison : l'authentification, la base, le temps réel et le stockage sont managés, et Firebase Cloud Messaging se charge des notifications push."
          >
            <div className="overflow-x-auto rounded-2xl border border-line bg-panel p-5">
              <svg
                viewBox="0 0 880 330"
                className="h-auto w-full min-w-[720px]"
                role="img"
                aria-label="Schéma d'architecture de Palabre"
              >
                <defs>
                  <marker
                    id="arrow"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                  >
                    <path d="M0 0 L10 5 L0 10 z" fill="var(--clay)" />
                  </marker>
                </defs>

                {/* Client */}
                <rect x="20" y="60" width="220" height="200" rx="14" fill="var(--raised)" stroke="var(--line-strong)" />
                <rect x="20" y="60" width="220" height="34" rx="14" fill="var(--clay)" />
                <rect x="20" y="80" width="220" height="14" fill="var(--clay)" />
                <text x="36" y="82" fill="#fff" fontSize="12.5" fontWeight="700" letterSpacing="0.14em">APP FLUTTER</text>
                {[
                  ["Écrans (Connexion, Fil, Contacts…)", 116],
                  ["State local + file d'envoi différé", 148],
                  ["Client Supabase (anon key)", 180],
                  ["FCM token enregistré", 212],
                  ["Aucune clé secrète embarquée", 244],
                ].map(([t, y]) => (
                  <g key={t as string}>
                    <circle cx="42" cy={(y as number) - 4} r="3" fill="var(--clay)" />
                    <text x="54" y={y as number} fill="var(--muted)" fontSize="12.5">{t as string}</text>
                  </g>
                ))}

                {/* Supabase */}
                <rect x="330" y="30" width="330" height="270" rx="14" fill="var(--raised)" stroke="var(--line-strong)" />
                <rect x="330" y="30" width="330" height="34" rx="14" fill="var(--indigo)" />
                <rect x="330" y="50" width="330" height="14" fill="var(--indigo)" />
                <text x="346" y="52" fill="#fff" fontSize="12.5" fontWeight="700" letterSpacing="0.14em">SUPABASE</text>
                {[
                  ["Auth · OTP SMS (Twilio/Vonage)", 96],
                  ["PostgreSQL + Row Level Security", 134],
                  ["Realtime · websockets (messages, typing)", 172],
                  ["Storage · photos, documents, vocaux", 210],
                  ["Edge Functions · jetons FCM, modération", 248],
                  ["TLS 1.3 sur tout le trafic", 282],
                ].map(([t, y]) => (
                  <g key={t as string}>
                    <rect x="350" y={(y as number) - 14} width="290" height="26" rx="7" fill="var(--bg2)" />
                    <text x="362" y={y as number} fill="var(--ink)" fontSize="12.5">{t as string}</text>
                  </g>
                ))}

                {/* FCM */}
                <rect x="710" y="110" width="150" height="110" rx="14" fill="var(--raised)" stroke="var(--line-strong)" />
                <rect x="710" y="110" width="150" height="34" rx="14" fill="var(--saffron)" />
                <rect x="710" y="130" width="150" height="14" fill="var(--saffron)" />
                <text x="726" y="132" fill="#17130F" fontSize="12.5" fontWeight="700" letterSpacing="0.12em">FCM</text>
                <text x="726" y="170" fill="var(--muted)" fontSize="12.5">Notifications push</text>
                <text x="726" y="192" fill="var(--muted)" fontSize="12.5">hors application</text>
                <text x="726" y="210" fill="var(--faint)" fontSize="11">Android · iOS</text>

                {/* liens */}
                <line x1="240" y1="130" x2="330" y2="130" stroke="var(--clay)" strokeWidth="2" markerEnd="url(#arrow)" />
                <text x="252" y="120" fill="var(--faint)" fontSize="11">HTTPS</text>
                <line x1="240" y1="210" x2="330" y2="210" stroke="var(--clay)" strokeWidth="2" markerEnd="url(#arrow)" />
                <text x="252" y="200" fill="var(--faint)" fontSize="11">realtime</text>
                <line x1="660" y1="165" x2="710" y2="165" stroke="var(--saffron)" strokeWidth="2" markerEnd="url(#arrow)" />
                <line x1="785" y1="110" x2="785" y2="70" stroke="var(--saffron)" strokeWidth="2" strokeDasharray="5 4" />
                <line x1="785" y1="70" x2="130" y2="70" stroke="var(--saffron)" strokeWidth="2" strokeDasharray="5 4" markerEnd="url(#arrow)" />
                <text x="620" y="62" fill="var(--faint)" fontSize="11">push hors ligne</text>
              </svg>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {[
                ["Transport", "HTTPS (TLS 1.3) uniquement, certificats gérés par Supabase. Aucune requête en clair."],
                ["Identité", "OTP SMS à 6 chiffres, session JWT de 30 jours, révocation immédiate côté serveur."],
                ["Coût réseau", "Polling adaptatif 1,5 s seulement si l'écran est actif ; repli sur Realtime en production."],
              ].map(([t, d]) => (
                <div key={t} className="rounded-2xl border border-line bg-panel p-4">
                  <p className="label text-clay">{t}</p>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{d}</p>
                </div>
              ))}
            </div>

            {/* Flutter */}
            <div className="mt-7 grid gap-5 lg:grid-cols-2">
              <div className="overflow-hidden rounded-2xl border border-line">
                <div className="flex items-center justify-between border-b border-line bg-bg2 px-4 py-2">
                  <span className="label text-faint">Arborescence Flutter</span>
                  <span className="label text-clay">Dart</span>
                </div>
                <pre
                  className="scroll-slim overflow-x-auto px-4 py-4 font-mono text-[12.5px] leading-[1.75]"
                  style={{ background: "#14110D", color: "#E7DCCB" }}
                >
                  <code>{`palabre/
├─ lib/
│  ├─ main.dart
│  ├─ app.dart              # thème clair/sombre, routes
│  ├─ core/
│  │  ├─ theme/             # émail, terre cuite, typo
│  │  ├─ supabase/          # client + file d'envoi
│  │  └─ push/fcm_service.dart
│  ├─ features/
│  │  ├─ auth/              connexion · verification
│  │  ├─ chats/             liste · conversation
│  │  ├─ contacts/          contacts · creation_groupe
│  │  ├─ profile/           profil · parametres
│  │  └─ settings/
│  └─ shared/widgets/       bulle, pastille, avatar
└─ supabase/
   ├─ migrations/0001_init.sql
   └─ functions/notify/index.ts`}</code>
                </pre>
              </div>

              <div className="rounded-2xl border border-line bg-panel p-5">
                <p className="label mb-3 text-faint">Écrans de la version 1</p>
                <ul className="divide-y divide-[var(--line)] text-[14px]">
                  {[
                    ["Connexion", "features/auth/connexion.dart"],
                    ["Vérification du code", "features/auth/verification.dart"],
                    ["Liste des discussions", "features/chats/liste_discussions.dart"],
                    ["Conversation", "features/chats/conversation.dart"],
                    ["Contacts", "features/contacts/contacts.dart"],
                    ["Création de groupe", "features/contacts/creation_groupe.dart"],
                    ["Profil", "features/profile/profil.dart"],
                    ["Paramètres", "features/profile/parametres.dart"],
                  ].map(([screen, file]) => (
                    <li key={screen} className="flex items-baseline gap-3 py-2.5">
                      <span className="w-44 shrink-0 font-semibold">{screen}</span>
                      <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-faint">
                        {file}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Section>

          {/* -------------------------------------------------- 02 */}
          <Section
            id="schema"
            n="02"
            title="Schéma de la base"
            lead="Dix tables, une règle centrale : un message n'existe que dans une conversation dont l'utilisateur est membre. La clé de lecture est la table conversation_members."
          >
            <div className="overflow-x-auto rounded-2xl border border-line bg-panel p-4">
              <svg
                viewBox="0 0 870 650"
                className="h-auto w-full min-w-[760px]"
                role="img"
                aria-label="Diagramme entité-relation de Palabre"
              >
                <g fill="none" stroke="var(--line-strong)" strokeWidth="1.5">
                  {/* profils → sessions */}
                  <path d="M24 150 L10 150 L10 420 L24 420" />
                  {/* profils → conversation_members */}
                  <path d="M254 118 L277 118 L277 268 L300 268" />
                  {/* profils → messages (expéditeur) */}
                  <path d="M254 152 L288 152 L288 448 L300 448" />
                  {/* phone_codes → profils */}
                  <path d="M129 214 L129 178" />
                  {/* conversations → conversation_members */}
                  <path d="M415 178 L415 214" />
                  {/* conversations → messages */}
                  <path d="M530 140 L556 140 L556 436 L530 436" />
                  {/* spine haut */}
                  <path d="M130 36 L130 14 L845 14" />
                  <path d="M845 14 L845 630" />
                  <path d="M845 80 L830 80" />
                  <path d="M845 236 L830 236" />
                  <path d="M845 400 L830 400" />
                  <path d="M845 560 L830 560" />
                </g>
                <g fill="var(--clay)">
                  <circle cx="300" cy="268" r="3.5" />
                  <circle cx="300" cy="448" r="3.5" />
                  <circle cx="415" cy="214" r="3.5" />
                  <circle cx="530" cy="436" r="3.5" />
                </g>
                <g fill="var(--faint)" fontSize="10.5" fontFamily="var(--font-plex)">
                  <text x="284" y="258">1:N</text>
                  <text x="292" y="438">1:N</text>
                  <text x="422" y="204">1:N</text>
                  <text x="562" y="426">1:N</text>
                  <text x="640" y="64">1:N</text>
                  <text x="640" y="220">1:N</text>
                  <text x="640" y="384">1:N</text>
                  <text x="640" y="544">1:1</text>
                </g>

                {TABLES.map((t) => {
                  const h = boxH(t.rows.length);
                  return (
                    <g key={t.name}>
                      <rect
                        x={t.x}
                        y={t.y}
                        width="230"
                        height={h}
                        rx="9"
                        fill="var(--raised)"
                        stroke="var(--line-strong)"
                      />
                      <path
                        d={`M${t.x} ${t.y + 9} a9 9 0 0 1 9 -9 h212 a9 9 0 0 1 9 9 v17 h-230 z`}
                        fill="var(--clay)"
                      />
                      <text
                        x={t.x + 12}
                        y={t.y + 18}
                        fill="#fff"
                        fontSize="11.5"
                        fontWeight="700"
                        letterSpacing="0.13em"
                        fontFamily="var(--font-archivo)"
                      >
                        {t.name}
                      </text>
                      {t.rows.map((r, i) => (
                        <text
                          key={r}
                          x={t.x + 12}
                          y={t.y + 26 + 15 + i * 18}
                          fill="var(--muted)"
                          fontSize="11"
                          fontFamily="var(--font-plex)"
                        >
                          {r}
                        </text>
                      ))}
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="mt-7 grid gap-5 lg:grid-cols-2">
              <div>
                <p className="label mb-3 text-faint">Tables de travail</p>
                <ul className="space-y-2.5 text-[14px] leading-relaxed text-muted">
                  <li>
                    <strong className="text-ink">phone_codes</strong> — code
                    OTP, expiration 5 min, 5 tentatives maximum.
                  </li>
                  <li>
                    <strong className="text-ink">sessions</strong> — jeton
                    opaque en cookie httpOnly, purge à l'expiration.
                  </li>
                  <li>
                    <strong className="text-ink">blocks / reports</strong> —
                    blocage réciproque et signalements de modération.
                  </li>
                  <li>
                    <strong className="text-ink">presence</strong> — battement
                    de cœur (en ligne) et indicateur de frappe, purgé après 20 s.
                  </li>
                  <li>
                    <strong className="text-ink">push_tokens</strong> — jetons
                    FCM par appareil, un par plateforme.
                  </li>
                </ul>
              </div>
              <div>
                <p className="label mb-3 text-faint">Index & performances</p>
                <ul className="space-y-2.5 text-[14px] leading-relaxed text-muted">
                  <li>
                    <span className="font-mono text-[13px] text-clay">
                      messages(conv, created_at)
                    </span>{" "}
                    — pagination du fil par conversation.
                  </li>
                  <li>
                    <span className="font-mono text-[13px] text-clay">
                      conversations(type)
                    </span>{" "}
                    — séparation privé / groupe.
                  </li>
                  <li>
                    Clé composite{" "}
                    <span className="font-mono text-[13px] text-clay">
                      (conversation_id, profile_id)
                    </span>{" "}
                    sur <em>conversation_members</em>.
                  </li>
                  <li>Messages limités à 400 par chargement, puis défilement.</li>
                  <li>
                    Médias en dessous de 1,4 Mo : le fil reste utilisable en 2G.
                  </li>
                </ul>
              </div>
            </div>
          </Section>

          {/* -------------------------------------------------- 03 */}
          <Section
            id="securite"
            n="03"
            title="Sécurité"
            lead="Chaque utilisateur accède uniquement à ses propres conversations. C'est une contrainte de modèle de données, pas un contrôle d'interface : les policies PostgreSQL l'appliquent même si le client est modifié."
          >
            <div className="grid gap-5 lg:grid-cols-2">
              <Code title={`lecture d'un message`}>
{`-- un message n'est lisible que si je suis
-- membre de sa conversation
create policy "read_own_messages" on messages
for select using (
  exists (
    select 1 from conversation_members m
    where m.conversation_id = messages.conversation_id
      and m.profile_id = auth.uid()
  )
);`}
              </Code>
              <Code title={`écriture d'un message`}>
{`-- je ne peux écrire que dans mes conversations,
-- et toujours en tant qu'expéditeur
create policy "insert_own_message" on messages
for insert with check (
  sender_id = auth.uid()
  and exists (
    select 1 from conversation_members m
    where m.conversation_id = messages.conversation_id
      and m.profile_id = auth.uid()
  )
);`}
              </Code>
              <Code title={`profil`}>
{`create policy "read_profile" on profiles
for select using (true);

create policy "update_own_profile" on profiles
for update using (id = auth.uid())
with check (id = auth.uid());

-- le numéro ne se change pas depuis l'application
alter table profiles alter column phone set not null;`}
              </Code>
              <Code title={`groupes : administrateur`}>
{`create policy "manage_members" on conversation_members
for all using (
  exists (
    select 1 from conversation_members a
    where a.conversation_id = conversation_members.conversation_id
      and a.profile_id = auth.uid()
      and a.role = 'admin'
  )
);`}
              </Code>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                ["Connexions chiffrées", "HTTPS obligatoire, HSTS, certificats renouvelés. Le trafic Realtime passe en wss://."],
                ["Aucune clé secrète dans l'app", "La clé anon est faite pour être publique ; la service_role et les clés SMS/FCM vivent côté serveur (Edge Functions) ou dans les secrets Supabase."],
                ["Blocage", "Une ligne dans blocks coupe les deux sens : envoi refusé (403) et lecture masquée côté interface."],
                ["Signalement", "Insertion anonyme dans reports, visible uniquement par la modération, avec motif et précisions."],
              ].map(([t, d]) => (
                <div key={t} className="rounded-2xl border border-line bg-panel p-4">
                  <p className="label text-clay">{t}</p>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{d}</p>
                </div>
              ))}
            </div>
          </Section>

          {/* -------------------------------------------------- 04 */}
          <Section
            id="temps-reel"
            n="04"
            title="Temps réel & notifications"
            lead="Trois canaux, une seule source de vérité : la base."
          >
            <div className="space-y-4">
              {[
                [
                  "Messages",
                  "Supabase Realtime s'abonne aux inserts de messages des conversations auxquelles le client est membre. Repli : rechargement périodique (c'est ce que fait cette démonstration web, toutes les 1,5 s).",
                ],
                [
                  "Indicateurs",
                  "presence.heartbeat_at alimente « en ligne » (fenêtre de 20 s), presence.typing_until alimente « en train d'écrire » (fenêtre de 4 s, renouvelée à chaque frappe).",
                ],
                [
                  "Statuts de lecture",
                  "sent → l'expéditeur a écrit ; delivered → le destinataire a récupéré le fil ; read → le destinataire a ouvert la discussion (conversation_members.last_read_at).",
                ],
                [
                  "Push (FCM)",
                  "L'app enregistre le jeton FCM dans push_tokens. Une Edge Function envoie la notification seulement si le destinataire est hors ligne : le corps ne contient jamais le texte du message, seulement « Nouveau message de … ».",
                ],
              ].map(([t, d], i) => (
                <div key={t} className="flex gap-5 border-b border-line pb-4 last:border-0">
                  <span className="font-mono text-[13px] text-clay">0{i + 1}</span>
                  <div>
                    <p className="text-[15px] font-semibold">{t}</p>
                    <p className="mt-1.5 max-w-3xl text-[14px] leading-relaxed text-muted">
                      {d}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Section>

          {/* -------------------------------------------------- 05 */}
          <Section
            id="methode"
            n="05"
            title="Méthode & tests"
            lead="Une fonctionnalité à la fois, livrée puis testée avec ces scénarios avant de passer à la suivante. Chaque lot se termine par un passage complet de la liste ci-dessous."
          >
            <div className="space-y-8">
              {[
                {
                  t: "Inscription par numéro + code SMS",
                  s: [
                    "Saisir 77 645 12 08 puis demander le code : le SMS part (ici, le code s'affiche en simulation).",
                    "Attendre 5 minutes : le code expire, le message « Code expiré » s'affiche.",
                    "Saisir un mauvais code 5 fois : la 6ᵉ tentative est refusée.",
                    "Rejouer le même numéro : le profil existant est réutilisé, aucun doublon.",
                  ],
                },
                {
                  t: "Profil : nom, photo, statut",
                  s: [
                    "Changer le nom et le statut, enregistrer : le nouveau nom apparaît dans les discussions de l'autre compte sans reconnexion.",
                    "Charger une photo de 5 Mo : elle est redimensionnée à 1280 px avant envoi.",
                    "Effacer le nom puis valider : le bouton reste inactif (2 caractères minimum).",
                  ],
                },
                {
                  t: "Recherche de contacts",
                  s: [
                    "Onglet Contacts → taper « Fatou » : filtrage par nom.",
                    "Taper un numéro partiel : filtrage par numéro (index ilike).",
                    "Taper une chasse close (« zzz ») : état vide explicite, pas d'écran blanc.",
                  ],
                },
                {
                  t: "Discussion privée en temps réel",
                  s: [
                    "Deux navigateurs (ou une fenêtre privée) sur le même numéro : ouvrir la même discussion dans les deux.",
                    "Envoyer un message : il apparaît côté récepteur en moins de 1,5 s.",
                    "Taper côté récepteur : « en train d'écrire » apparaît côté émetteur et disparaît 4 s après l'arrêt.",
                    "Fermer l'onglet récepteur, envoyer puis rouvrir : les messages sont récupérés, aucun doublon.",
                  ],
                },
                {
                  t: "Envoyé · reçu · lu · en ligne",
                  s: [
                    "Envoyer : une coche (envoyé).",
                    "Le destinataire ouvre l'app sans ouvrir la discussion : deux coches (reçu).",
                    "Il ouvre la discussion : deux coches indigo (lu).",
                    "Présence : « en ligne » disparaît 20 s après la fermeture de l'onglet.",
                  ],
                },
                {
                  t: "Photos, documents, messages vocaux",
                  s: [
                    "Joindre une photo : compression automatique, aperçu dans le fil, ouverture en plein écran au clic.",
                    "Joindre un PDF : nom, taille, téléchargement par un clic.",
                    "Micro : autoriser l'accès, parler 5 s, Envoyer → lecture avec forme d'onde et durée.",
                    "Refuser le micro : message d'erreur explicite, l'application ne plante pas.",
                  ],
                },
                {
                  t: "Groupes avec administrateur",
                  s: [
                    "Créer un groupe avec 2 contacts : le créateur est admin, les autres members sont « member ».",
                    "Envoyer un message : l'expéditeur est identifié dans le bulle.",
                    "Vérifier qu'un contact non membre reçoit 403 sur /api/sync?conversation=<id>.",
                  ],
                },
                {
                  t: "Notifications push",
                  s: [
                    "Paramètres → activer les notifications : le navigateur demande la permission.",
                    "Recevoir un message dans un onglet en arrière-plan : notification affichée.",
                    "Refuser la permission : message clair, pas de boucle de demande.",
                    "En production Flutter : désigner un appareil, tuer l'app, recevoir la push FCM.",
                  ],
                },
              ].map((f, fi) => (
                <div key={f.t} className="rounded-3xl border border-line bg-panel p-5 sm:p-6">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-[12px] text-clay">
                      F{fi + 1}
                    </span>
                    <h3 className="font-display text-[19px] font-semibold">{f.t}</h3>
                  </div>
                  <ol className="mt-3">
                    {f.s.map((step, i) => (
                      <Step key={step} n={i + 1}>
                        {step}
                      </Step>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </Section>

          {/* -------------------------------------------------- 06 */}
          <Section
            id="demo"
            n="06"
            title="Cette démonstration"
            lead="L'application que vous venez d'utiliser est la maquette exécutable du cahier des charges : mêmes écrans, mêmes règles d'accès, mêmes indicateurs."
          >
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-2xl border border-line bg-panel p-5">
                <p className="label text-clay">Identique au cahier des charges</p>
                <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-muted">
                  <li>· Inscription par numéro + code à 6 chiffres</li>
                  <li>· Profil (nom, photo, statut) et paramètres</li>
                  <li>· Recherche de contacts et discussion privée</li>
                  <li>· Statuts envoyé / reçu / lu, frappe, présence</li>
                  <li>· Photos, documents, messages vocaux</li>
                  <li>· Groupes avec administrateur</li>
                  <li>· Notifications navigateur (substitut de FCM)</li>
                  <li>· Blocage et signalement</li>
                  <li>· Mode clair / mode sombre, interface en français</li>
                </ul>
              </div>
              <div className="rounded-2xl border border-line bg-panel p-5">
                <p className="label text-faint">Adaptations de la démo</p>
                <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-muted">
                  <li>
                    · <strong className="text-ink">Flutter → Next.js</strong> :
                    l'interface est rejouée en web pour être testable ici, avec le
                    même schéma PostgreSQL.
                  </li>
                  <li>
                    · <strong className="text-ink">Supabase → Drizzle/pg</strong> :
                    routes API qui appliquent exactement les mêmes contrôles
                    d'appartenance que les policies RLS.
                  </li>
                  <li>
                    · <strong className="text-ink">Realtime → polling 1,5 s</strong> :
                    comportement observable, sans dépendance externe.
                  </li>
                  <li>
                    · <strong className="text-ink">SMS → simulation</strong> : le
                    code s'affiche à l'écran faute de prestataire configuré.
                  </li>
                  <li>
                    · <strong className="text-ink">FCM → Notification API</strong> :
                    même parcours de permission, même corps de notification.
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-clay/40 bg-claysoft p-5">
              <p className="text-[14.5px] leading-relaxed text-claydeep">
                <strong>Prochaine étape livrée par lot :</strong> chaque
                fonctionnalité est implémentée puis validée avec son scénario
                F1 → F8 avant de démarrer la suivante. Les écrans Flutter
                correspondants sont décrits par les mêmes parcours.
              </p>
            </div>

            <Link
              href="/"
              className="mt-8 inline-flex items-center gap-3 rounded-full bg-clay px-6 py-3.5 text-[14px] font-semibold text-white hover:bg-claydeep"
            >
              <Mark size={18} /> Retour à la palabre
            </Link>
          </Section>
        </main>
      </div>

      <footer className="border-t border-line bg-panel">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-7">
          <Brand size={28} />
          <p className="text-[12.5px] text-faint">
            Dossier technique · version 1 · Flutter + Supabase + FCM
          </p>
        </div>
      </footer>
    </div>
  );
}
