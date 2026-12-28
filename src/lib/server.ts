import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { randomBytes } from "crypto";
import { db } from "@/db";
import { conversationMembers, profiles, sessions } from "@/db/schema";
import type { PublicProfile } from "@/lib/types";

export const SID = "palabre_sid";
const THIRTY_DAYS = 60 * 60 * 24 * 30;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Enveloppe unique : toute exception devient une réponse JSON propre. */
export function route<T extends Request>(
  handler: (req: T) => Promise<Response>,
): (req: T) => Promise<Response> {
  return async (req: T) => {
    try {
      return await handler(req);
    } catch (err) {
      if (err instanceof ApiError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      console.error("[palabre]", err);
      return NextResponse.json(
        { error: "Erreur serveur. Réessayez dans un instant." },
        { status: 500 },
      );
    }
  };
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export async function currentProfile(): Promise<PublicProfile | null> {
  const store = await cookies();
  const token = store.get(SID)?.value;
  if (!token) return null;
  const rows = await db
    .select({
      id: profiles.id,
      name: profiles.name,
      about: profiles.about,
      phone: profiles.phone,
      photoUrl: profiles.photoUrl,
      readReceiptsEnabled: profiles.readReceiptsEnabled,
      presenceEnabled: profiles.presenceEnabled,
      suspendedAt: profiles.suspendedAt,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(profiles, eq(sessions.profileId, profiles.id))
    .where(eq(sessions.token, token))
    .limit(1);
  const row = rows[0];
  if (!row || row.expiresAt.getTime() < Date.now()) return null;
  if (row.suspendedAt) throw new ApiError(403, "Ce compte est suspendu. Contactez l’administration PALABRE.");
  const { expiresAt: _drop, suspendedAt: _suspended, ...profile } = row;
  return profile;
}

export async function requireProfile(): Promise<PublicProfile> {
  const profile = await currentProfile();
  if (!profile) throw new ApiError(401, "Session expirée. Reconnectez-vous.");
  return profile;
}

/** Accès administrateur fermé par défaut : seuls les UUID explicitement configurés côté serveur sont admis. */
export async function requireAdmin(): Promise<PublicProfile> {
  const profile = await requireProfile();
  const allowed = (process.env.PALABRE_ADMIN_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  if (!allowed.length || !allowed.includes(profile.id)) {
    throw new ApiError(403, "Accès réservé à l’administration PALABRE.");
  }
  return profile;
}

/** Règle de sécurité n°1 : on ne rejoint que ses propres conversations. */
export async function assertMember(conversationId: string, profileId: string) {
  const rows = await db
    .select()
    .from(conversationMembers)
    .where(
      and(
        eq(conversationMembers.conversationId, conversationId),
        eq(conversationMembers.profileId, profileId),
      ),
    )
    .limit(1);
  if (!rows.length) {
    throw new ApiError(403, "Accès refusé : cette discussion ne vous appartient pas.");
  }
  return rows[0];
}

export async function createSession(profileId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + THIRTY_DAYS * 1000);
  await db.insert(sessions).values({ token, profileId, expiresAt });
  const store = await cookies();
  store.set(SID, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: THIRTY_DAYS,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SID)?.value;
  if (token) {
    await db.delete(sessions).where(eq(sessions.token, token));
    store.delete(SID);
  }
}

/** Normalise saisi → chiffres purs (format stocké), indicatif +221 par défaut. */
export function normalizePhone(input: string) {
  let digits = (input || "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length < 8 || digits.length > 15) return null;
  // Saisie locale (8 chiffres, Togo) : on applique l'indicatif affiché à l'écran.
  if (digits.length === 8) digits = `228${digits}`;
  return digits;
}
