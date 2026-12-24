import { NextRequest } from "next/server";
import { db } from "@/db";
import { pushSubs } from "@/db/schema";
import { vapid } from "@/lib/push";
import { ApiError, json, requireProfile, route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  await requireProfile();
  return json({ key: (await vapid()).publicKey });
});

export const POST = route(async (req: NextRequest) => {
  const me = await requireProfile();
  const sub = await req.json();
  const hote = new URL(String(sub.endpoint)).hostname;
  // Seuls les services de notification des navigateurs sont acceptés.
  if (!/(^|\.)(googleapis\.com|mozilla\.com|apple\.com|windows\.com)$/.test(hote)) throw new ApiError(400, "Abonnement refusé.");
  const value = { endpoint: String(sub.endpoint), profileId: me.id, sub: JSON.stringify(sub) };
  await db.insert(pushSubs).values(value).onConflictDoUpdate({ target: pushSubs.endpoint, set: value });
  return json({ ok: true });
});
