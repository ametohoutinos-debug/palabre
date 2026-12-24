import { destroySession, json, route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const POST = route(async () => {
  await destroySession();
  return json({ ok: true });
});
