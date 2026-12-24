import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { blocks, profiles } from "@/db/schema";
import { ApiError, json, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Liste des utilisateurs bloqués par l'utilisateur connecté. */
export const GET = route(async () => {
  const me = await requireProfile();
  const rows = await db
    .select({
      id: profiles.id,
      name: profiles.name,
      about: profiles.about,
      phone: profiles.phone,
      photoUrl: profiles.photoUrl,
    })
    .from(blocks)
    .innerJoin(profiles, eq(blocks.blockedId, profiles.id))
    .where(eq(blocks.blockerId, me.id));
  return json({ blocked: rows });
});

/** Blocage : plus aucun échange possible dans les deux sens. */
export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const body = await req.json().catch(() => ({}));
  const profileId = String(body.profileId ?? "");
  if (!profileId || profileId === me.id) {
    throw new ApiError(400, "Utilisateur invalide.");
  }
  const target = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.id, profileId))
    .limit(1);
  if (!target.length) throw new ApiError(404, "Utilisateur introuvable.");

  await db
    .insert(blocks)
    .values({ blockerId: me.id, blockedId: profileId })
    .onConflictDoNothing();

  return json({ ok: true, profileId });
});

/** Déblocage. */
export const DELETE = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const body = await req.json().catch(() => ({}));
  const profileId = String(body.profileId ?? "");
  await db
    .delete(blocks)
    .where(
      and(eq(blocks.blockerId, me.id), eq(blocks.blockedId, profileId)),
    );
  return json({ ok: true, profileId });
});
