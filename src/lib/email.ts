import { createHash, randomInt } from "crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { emailCodes } from "@/db/schema";
import { ApiError } from "@/lib/server";

const empreinte = (c: string) => createHash("sha256").update(c).digest("hex");

/** Envoie un code (10 min) via l'API Brevo. Une demande par minute au plus. */
export async function envoyerCode(phone: string, email: string) {
  const [ancien] = await db.select().from(emailCodes).where(eq(emailCodes.phone, phone));
  if (ancien && ancien.expiresAt.getTime() > Date.now() + 9 * 60_000) throw new ApiError(429, "Patientez une minute avant de redemander un code.");
  const code = String(randomInt(100000, 1000000));
  const res = await fetch(process.env.BREVO_URL ?? "https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({ sender: { name: "Palabre", email: process.env.MAIL_FROM }, to: [{ email }], subject: "Votre code Palabre", textContent: `Votre code : ${code} (valable 10 minutes).` }),
  });
  if (!res.ok) throw new ApiError(502, "L’e-mail n’a pas pu être envoyé.");
  const value = { phone, email, codeHash: empreinte(code), attempts: 0, expiresAt: new Date(Date.now() + 10 * 60_000) };
  await db.insert(emailCodes).values(value).onConflictDoUpdate({ target: emailCodes.phone, set: value });
}

export async function verifierCode(phone: string, email: string, code: string) {
  const [r] = await db.select().from(emailCodes).where(eq(emailCodes.phone, phone));
  if (!r || r.email !== email || r.expiresAt.getTime() < Date.now() || r.attempts >= 5) throw new ApiError(410, "Code expiré. Demandez-en un nouveau.");
  if (r.codeHash !== empreinte(code)) {
    await db.update(emailCodes).set({ attempts: r.attempts + 1 }).where(eq(emailCodes.phone, phone));
    throw new ApiError(401, "Code incorrect.");
  }
  await db.delete(emailCodes).where(eq(emailCodes.phone, phone));
}
