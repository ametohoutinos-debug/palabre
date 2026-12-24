import { Mark } from "@/components/Logo";
import { initials } from "@/lib/format";

const PALETTES: [string, string][] = [
  ["#B8431E", "#8E3115"],
  ["#22344F", "#16233A"],
  ["#2F7D62", "#1E5744"],
  ["#C0842A", "#8E5F16"],
  ["#7C4B5E", "#57313F"],
  ["#3E6B7A", "#284A56"],
];

function hash(input: string) {
  let h = 0;
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) >>> 0;
  return h;
}

export function Avatar({
  name,
  photoUrl,
  seed = "",
  size = 44,
  group = false,
  online = false,
  className = "",
}: {
  name: string;
  photoUrl?: string | null;
  seed?: string;
  size?: number;
  group?: boolean;
  online?: boolean;
  className?: string;
}) {
  const [a, b] = PALETTES[hash(seed || name) % PALETTES.length];
  const dot = Math.max(8, Math.round(size * 0.24));

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${className}`}
      style={{ width: size, height: size }}
    >
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoUrl}
          alt={name}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : group ? (
        <span
          className="flex h-full w-full items-center justify-center text-white"
          style={{ background: `linear-gradient(145deg, ${a}, ${b})` }}
        >
          <Mark size={Math.round(size * 0.55)} />
        </span>
      ) : (
        <span
          className="flex h-full w-full items-center justify-center font-display font-semibold text-white"
          style={{
            background: `linear-gradient(145deg, ${a}, ${b})`,
            fontSize: Math.round(size * 0.4),
          }}
        >
          {initials(name)}
        </span>
      )}
      {online && (
        <span
          className="absolute bottom-0 right-0 rounded-full border-2"
          style={{
            width: dot,
            height: dot,
            background: "var(--jade)",
            borderColor: "var(--panel)",
          }}
        />
      )}
    </span>
  );
}
