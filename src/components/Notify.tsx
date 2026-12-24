"use client";

import { useEffect, useState } from "react";

async function abonner() {
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const { key } = await (await fetch("/api/push")).json();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) });
}

export function Notify() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!("PushManager" in window) || !("Notification" in window)) return;
    if (Notification.permission === "granted") abonner().catch(() => setVisible(true));
    else setVisible(Notification.permission === "default");
  }, []);
  if (!visible) return null;
  return (
    <button
      onClick={async () => {
        if ((await Notification.requestPermission()) === "granted") await abonner().catch(() => {});
        setVisible(false);
      }}
      className="fixed bottom-24 right-3 z-40 rounded-full bg-clay px-4 py-2 text-sm font-semibold text-white shadow-lg"
    >
      Activer les notifications
    </button>
  );
}
