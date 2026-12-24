import { NextRequest } from "next/server";
import { db } from "@/db";
import { reports } from "@/db/schema";
import { ApiError, json, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";

const REASONS = ["spam", "harcèlement", "usurpation", "contenu", "autre"];

/** Signalement d'un utilisateur — transmis à la modération Palabre. */
export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const body = await req.json().catch(() => ({}));
  const reportedId = String(body.reportedId ?? "");
  const reason = String(body.reason ?? "autre");
  if (!reportedId || reportedId === me.id) {
    throw new ApiError(400, "Utilisateur à signaler invalide.");
  }
  if (!REASONS.includes(reason)) throw new ApiError(400, "Motif inconnu.");

  await db.insert(reports).values({
    reporterId: me.id,
    reportedId,
    reason,
    details: typeof body.details === "string" ? body.details.slice(0, 500) : null,
  });

  return json({
    ok: true,
    message: "Signalement enregistré. Notre équipe de modération va l'examiner.",
  });
});
