"use client";
import { useEffect } from "react";
import { chime } from "@/lib/chime";

/**
 * تنبيه صوتي بوصول إشعار والموقع مفتوح (قرار المالك 2026-11-27): عامل الخدمة يرسل للصفحات
 * المفتوحة رسالة مع كل إشعار، فتُصدر نغمة واهتزازًا. والموقع مغلق: صوت إشعار الجهاز نفسه.
 */
export function PushChime() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "jdatna:push") chime();
      // الضغط على إشعار والموقع في الخلفية: عامل الخدمة يطلب فتح إجرائه (طلب المالك 2026-11-29).
      if (event.data?.type === "jdatna:open") {
        const to = new URL(String(event.data.url ?? "/"), location.origin);
        if (to.origin === location.origin) location.assign(to.href);
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () =>
      navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);
  return null;
}
