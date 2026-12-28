import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { ApiError, json, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Mise à jour du profil : nom, statut texte, photo. */
export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const body = await req.json().catch(() => ({}));

  const patch: Partial<typeof profiles.$inferInsert> = {};

  if (typeof body.name === "string") {
    const name = body.name.trim().slice(0, 40);
    if (name.length < 2) throw new ApiError(400, "Le nom doit faire 2 caractères minimum.");
    patch.name = name;
  }
  if (typeof body.about === "string") {
    patch.about = body.about.trim().slice(0, 90) || "Disponible";
  }
  if (typeof body.readReceiptsEnabled === "boolean") {
    patch.readReceiptsEnabled = body.readReceiptsEnabled;
  }
  if (typeof body.presenceEnabled === "boolean") {
    patch.presenceEnabled = body.presenceEnabled;
  }
  if (body.photoUrl === null) {
    patch.photoUrl = null;
  } else if (typeof body.photoUrl === "string") {
    if (body.photoUrl.length > 1_400_000) {
      throw new ApiError(400, "Photo trop lourde (1,4 Mo max).");
    }
    patch.photoUrl = body.photoUrl;
  }

  if (!Object.keys(patch).length) throw new ApiError(400, "Rien à mettre à jour.");

  const updated = await db
    .update(profiles)
    .set(patch)
    .where(eq(profiles.id, me.id))
    .returning();

  const row = updated[0];
  return json({
    profile: {
      id: row.id,
      name: row.name,
      about: row.about,
      phone: row.phone,
      photoUrl: row.photoUrl,
      readReceiptsEnabled: row.readReceiptsEnabled,
      presenceEnabled: row.presenceEnabled,
    },
  });
});
