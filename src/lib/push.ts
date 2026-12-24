import { eq, inArray } from "drizzle-orm";
import webpush from "web-push";
import { db } from "@/db";
import { appConfig, pushSubs } from "@/db/schema";

/** Clés VAPID créées une seule fois puis gardées en base (jamais dans le code). */
export async function vapid(): Promise<{ publicKey: string; privateKey: string }> {
  await db.insert(appConfig).values({ key: "vapid", value: JSON.stringify(webpush.generateVAPIDKeys()) }).onConflictDoNothing();
  const [row] = await db.select().from(appConfig).where(eq(appConfig.key, "vapid"));
  return JSON.parse(row.value);
}

/** Notification sans le contenu du message. Une erreur ne bloque jamais l'envoi. */
export async function notifier(profileIds: string[], body: string) {
  if (!profileIds.length) return;
  try {
    const keys = await vapid();
    const subs = await db.select().from(pushSubs).where(inArray(pushSubs.profileId, profileIds));
    await Promise.all(
      subs.map((s) =>
        webpush
          .sendNotification(JSON.parse(s.sub), body, { TTL: 3600, timeout: 5000, vapidDetails: { subject: "https://palabre.onrender.com", ...keys } })
          .catch(async (e) => {
            if (e.statusCode === 404 || e.statusCode === 410) await db.delete(pushSubs).where(eq(pushSubs.endpoint, s.endpoint));
          }),
      ),
    );
  } catch (e) {
    console.error("[push]", e);
  }
}
