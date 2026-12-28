import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { profiles, sessions } from "@/db/schema";
import { ApiError, createSession, json, normalizePhone, route } from "@/lib/server";

export const dynamic = "force-dynamic";

// Frein aux essais répétés (en mémoire : un seul serveur).
const essais = new Map<string, { n: number; fin: number }>();

const hacher = (mdp: string, sel = randomBytes(16).toString("hex")) => `${sel}:${scryptSync(mdp, sel, 64).toString("hex")}`;

export const POST = route(async (req: NextRequest) => {
  const body = await req.json().catch(() => ({}));
  const phone = normalizePhone(String(body.phone ?? ""));
  const password = String(body.password ?? "");
  if (!phone) throw new ApiError(400, "Numéro invalide. Exemple : 90 12 34 56.");
  if (password.length < 8 || password.length > 100) throw new ApiError(400, "Le mot de passe doit avoir au moins 8 caractères.");

  const e = essais.get(phone);
  const actif = e && e.fin > Date.now() ? e : { n: 0, fin: Date.now() + 15 * 60_000 };
  if (actif.n >= 8) throw new ApiError(429, "Trop de tentatives. Réessayez dans 15 minutes.");

  let code: string | undefined;
  let [profile] = await db.select().from(profiles).where(eq(profiles.phone, phone)).limit(1);
  const isNew = Boolean(body.register);
  if (isNew) {
    if (profile) throw new ApiError(409, "Ce numéro a déjà un compte. Connectez-vous.");
    const email = null;
    code = randomBytes(8).toString("hex");
    [profile] = await db.insert(profiles).values({ phone, email, passwordHash: hacher(password), recoveryHash: hacher(code) }).returning();
  } else {
    const reset = String(body.code ?? "").replace(/\s/g, "").toLowerCase();
    const [sel, attendu] = ((reset ? profile?.recoveryHash : profile?.passwordHash) ?? "").split(":");
    const ok = Boolean(attendu) && timingSafeEqual(Buffer.from(hacher(reset || password, sel)), Buffer.from(`${sel}:${attendu}`));
    if (!ok) {
      essais.set(phone, { ...actif, n: actif.n + 1 });
      throw new ApiError(401, "Informations incorrectes.");
    }
    essais.delete(phone);
    if (reset) {
      // Nouveau mot de passe, nouveau code, anciennes sessions fermées.
      code = randomBytes(8).toString("hex");
      await db.update(profiles).set({ passwordHash: hacher(password), recoveryHash: hacher(code) }).where(eq(profiles.id, profile.id));
      await db.delete(sessions).where(eq(sessions.profileId, profile.id));
    }
  }

  if (profile.suspendedAt) throw new ApiError(403, "Ce compte est suspendu. Contactez l’administration PALABRE.");

  await createSession(profile.id);
  return json({
    ok: true,
    isNew,
    code,
    profile: { id: profile.id, name: profile.name, about: profile.about, phone: profile.phone, photoUrl: profile.photoUrl },
  });
});
