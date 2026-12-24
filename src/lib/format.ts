const DAY = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MONTH = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

function d(iso: string | Date) {
  return typeof iso === "string" ? new Date(iso) : iso;
}

export function timeLabel(iso: string | Date): string {
  const t = d(iso);
  return `${String(t.getHours()).padStart(2, "0")}:${String(
    t.getMinutes(),
  ).padStart(2, "0")}`;
}

export function dayKey(iso: string | Date): string {
  const t = d(iso);
  return `${t.getFullYear()}-${t.getMonth()}-${t.getDate()}`;
}

export function dayLabel(iso: string | Date): string {
  const t = d(iso);
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86400000);
  if (dayKey(t) === dayKey(now)) return "Aujourd'hui";
  if (dayKey(t) === dayKey(yesterday)) return "Hier";
  return `${DAY[t.getDay()]} ${t.getDate()} ${MONTH[t.getMonth()]}`;
}

/** Liste de discussions : heure, hier, jour de la semaine, puis date. */
export function listStamp(iso: string | Date): string {
  const t = d(iso);
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86400000);
  if (dayKey(t) === dayKey(now)) return timeLabel(t);
  if (dayKey(t) === dayKey(yesterday)) return "hier";
  if (now.getTime() - t.getTime() < 6 * 86400000) return DAY[t.getDay()];
  return `${t.getDate()} ${MONTH[t.getMonth()]}`;
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Numéros stockés en chiffres purs, affichés en indicatif international. */
const CALLING: Record<string, [number, number[]]> = {
  "221": [9, [2, 3, 2, 2]], // Sénégal
  "225": [10, [2, 2, 2, 2, 2]], // Côte d'Ivoire
  "223": [8, [2, 2, 2, 2]], // Mali
  "226": [8, [2, 2, 2, 2]], // Burkina Faso
  "224": [9, [3, 2, 2, 2]], // Guinée
  "228": [8, [2, 2, 2, 2]], // Togo
  "229": [10, [2, 2, 2, 2, 2]], // Bénin
  "237": [9, [3, 2, 2, 2]], // Cameroun
  "212": [9, [3, 2, 2, 2]], // Maroc
  "213": [9, [3, 2, 2, 2]], // Algérie
  "33": [9, [1, 2, 2, 2, 2]], // France
  "32": [9, [2, 2, 2, 2, 1]], // Belgique
};

export function formatPhone(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.length < 6) return `+${digits}`;
  for (const [code, spec] of Object.entries(CALLING)) {
    if (digits.startsWith(code)) {
      const rest = digits.slice(code.length);
      const [len, groups] = spec;
      const cc = `+${code}`;
      if (rest.length <= len) {
        let out = "";
        let i = 0;
        for (const g of groups) {
          if (i >= rest.length) break;
          out += (out ? " " : "") + rest.slice(i, i + g);
          i += g;
        }
        if (i < rest.length) out += " " + rest.slice(i);
        return `${cc} ${out}`.trim();
      }
      return `+${digits}`;
    }
  }
  return `+${digits}`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} Ko`;
  return `${(n / (1024 * 1024)).toFixed(1)} Mo`;
}
