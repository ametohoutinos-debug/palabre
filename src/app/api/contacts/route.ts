import { and, asc, eq, ilike, ne, or, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { blocks, profiles } from "@/db/schema";
import { json, normalizePhone, requireProfile, route } from "@/lib/server";
import type { PublicProfile } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Recherche de contacts par nom ou numéro (index de nom en base). */
export const GET = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  const safe = q.replace(/[%_\\]/g, " ").slice(0, 40);

  const rows = safe
    ? await db
        .select({
          id: profiles.id,
          name: profiles.name,
          about: profiles.about,
          phone: profiles.phone,
          photoUrl: profiles.photoUrl,
          blocked: blocks.blockedId,
        })
        .from(profiles)
        .leftJoin(
          blocks,
          and(eq(blocks.blockerId, me.id), eq(blocks.blockedId, profiles.id)),
        )
        .where(
          and(
            ne(profiles.id, me.id),
            or(
              ilike(profiles.name, `%${safe}%`),
              ilike(profiles.phone, `%${safe.replace(/\s/g, "")}%`),
            ),
          ),
        )
        .orderBy(asc(profiles.name))
        .limit(30)
    : await db
        .select({
          id: profiles.id,
          name: profiles.name,
          about: profiles.about,
          phone: profiles.phone,
          photoUrl: profiles.photoUrl,
          blocked: blocks.blockedId,
        })
        .from(profiles)
        .leftJoin(
          blocks,
          and(eq(blocks.blockerId, me.id), eq(blocks.blockedId, profiles.id)),
        )
        .where(ne(profiles.id, me.id))
        .orderBy(asc(profiles.name))
        .limit(40);

  const connus = await db.execute(sql`
    SELECT DISTINCT y.profile_id AS id FROM conversation_members x
    JOIN conversation_members y ON y.conversation_id = x.conversation_id
    WHERE x.profile_id = ${me.id}
  `);
  const ids = new Set(connus.rows.map((r) => r.id));
  const numero = normalizePhone(q);
  const visibles = rows.filter((r) => ids.has(r.id) || r.phone === numero);
  if (numero && !visibles.some((r) => r.phone === numero)) {
    const [p] = await db.select().from(profiles).where(eq(profiles.phone, numero)).limit(1);
    if (p && p.id !== me.id) visibles.push({ id: p.id, name: p.name, about: p.about, phone: p.phone, photoUrl: p.photoUrl, blocked: null });
  }

  const list: (PublicProfile & { blocked: boolean })[] = visibles.map((r) => ({
    id: r.id,
    name: r.name,
    about: r.about,
    phone: r.phone,
    photoUrl: r.photoUrl,
    blocked: !!r.blocked,
  }));

  return json({ contacts: list, query: q });
});

export async function POST() {
  return json({ error: "Méthode non autorisée" }, 405);
}
