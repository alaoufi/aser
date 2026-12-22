/*
 * عامل خدمة «أكلات جدتنا»: إشعارات الجوال، وصفحة «نعيد الاتصال» عند تعذّر الشبكة.
 * لا تُخزَّن صفحات الموقع (تظهر التعديلات فورًا)؛ المخزَّن صفحة الانقطاع وحدها.
 */
const OFFLINE_CACHE = "jdatna-offline-v5";
const OFFLINE_URL = "/offline.html";
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" })))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) => k.startsWith("jdatna-offline-") && k !== OFFLINE_CACHE,
            )
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
// فتح صفحة: من الشبكة دائمًا. إن انقطع الاتصال، أو كان الموقع يُعاد تشغيله لتحديث (502/503/504)،
// تظهر صفحة «نعيد الاتصال» من جدتنا بالسبب بدل صفحة خطأ المتصفح أو البوابة.
const offlinePage = () =>
  caches
    .match(OFFLINE_URL)
    .then(
      (page) =>
        page ||
        new Response(
          "<!doctype html><meta charset=utf-8><title>أكلات جدتنا</title><p dir=rtl>تعذّر الاتصال. أعد المحاولة بعد قليل.</p>",
          { headers: { "Content-Type": "text/html; charset=utf-8" } },
        ),
    );
// الشبكة الضعيفة (بلاغ المالك 2026-12-01: تظهر صفحة الانقطاع في جدتنا والتطبيقات الأخرى تعمل): انقطاع
// لحظي في الجوال لا يعني أن الإنترنت مقطوع، فيُعاد الطلب مرتين (بعد ثانية ثم ثانيتين) قبل صفحة الانقطاع.
// وبلا إنترنت أصلًا تظهر الصفحة فورًا.
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function navigateWithRetry(request) {
  for (let i = 0; ; i++) {
    try {
      const response = await fetch(request);
      if (![502, 503, 504].includes(response.status) || i >= 2)
        return [502, 503, 504].includes(response.status)
          ? offlinePage()
          : response;
    } catch {
      if (i >= 2 || self.navigator?.onLine === false) return offlinePage();
    }
    await wait(1000 * (i + 1));
  }
}
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(navigateWithRetry(event.request));
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "أكلات جدتنا", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "أكلات جدتنا";
  // قرار المالك 2026-11-27: تنبيه صوتي مع كل إشعار. الصوت صريح (silent: false)، والصفحات المفتوحة
  // تُبلَّغ لتُصدر نغمتها، لأن الجهاز قد لا يُصدر صوتًا والموقع أمام صاحبه.
  const tellPages = self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((windows) => {
      for (const w of windows) w.postMessage({ type: "jdatna:push", title });
    })
    .catch(() => {});
  // لا إشعار إن كانت المحادثة نفسها مفتوحة وظاهرة أمامه الآن؛ وإلا يصله دائمًا، والتطبيق مغلق أو
  // في صفحة أخرى أو محادثة أخرى (طلب المالك 2026-12-16).
  const target = data.url ? new URL(data.url, self.location.origin) : null;
  const watching = target
    ? self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((windows) =>
          windows.some((w) => {
            if (w.visibilityState !== "visible" || !w.focused) return false;
            const at = new URL(w.url);
            return (
              target.pathname === "/messages" &&
              at.pathname === "/messages" &&
              at.searchParams.get("c") === target.searchParams.get("c") &&
              Boolean(target.searchParams.get("c"))
            );
          }),
        )
        .catch(() => false)
    : Promise.resolve(false);
  event.waitUntil(
    Promise.all([
      tellPages,
      watching.then((skip) =>
        skip
          ? undefined
          : self.registration.showNotification(title, {
              body: data.body || "",
              icon: "/brand/app-icon-192.png",
              badge: "/brand/jdatna-icon.png",
              dir: "rtl",
              lang: "ar",
              tag: data.tag,
              renotify: Boolean(data.tag),
              silent: false,
              // رسائل الإدارة تبقى ظاهرة في المتصفح حتى يفتحها صاحبها أو يغلقها (2026-12-18).
              requireInteraction: Boolean(data.sticky),
              vibrate: [200, 100, 200],
              data: { url: data.url || "/" },
            }),
      ),
    ]),
  );
});

// المتصفح قد يجدّد اشتراك الإشعارات وحده والتطبيق مغلق (بلاغ المالك 2026-12-22: رسالة الإدارة لم تصل إلا بعد
// فتح التطبيق). يُربط الاشتراك الجديد بالحساب فورًا، فلا ينتظر الخادم فتح الموقع ليعرف العنوان الجديد.
function keyBytes(base64) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
self.addEventListener("pushsubscriptionchange", (event) => {
  const old = event.oldSubscription;
  event.waitUntil(
    (async () => {
      let sub = event.newSubscription;
      if (!sub) {
        let key = old && old.options && old.options.applicationServerKey;
        if (!key) {
          const r = await fetch("/api/push/key", { credentials: "same-origin" });
          key = keyBytes((await r.json()).publicKey);
        }
        sub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        });
      }
      const send = (method, body) =>
        fetch("/api/push/subscribe", {
          method,
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
      await send("POST", sub.toJSON());
      if (old && old.endpoint !== sub.endpoint)
        await send("DELETE", { endpoint: old.endpoint }).catch(() => {});
    })().catch(() => {}),
  );
});

// الضغط على الإشعار يفتح إجراءه نفسه (المحادثة أو الطلب)، والموقع في الخلفية أو مغلق
// (طلب المالك 2026-11-29). الصفحة غير المرتبطة بعامل الخدمة لا تقبل navigate()،
// فتُطلب منها الانتقال برسالة، وإن تعذّر كل ذلك تُفتح نافذة جديدة على الرابط.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(
    (event.notification.data && event.notification.data.url) || "/",
    self.location.origin,
  ).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const w = windows.find(
        (c) => new URL(c.url).origin === self.location.origin,
      );
      if (!w) return self.clients.openWindow(url);
      try {
        await w.focus();
      } catch {}
      if (w.url === url) return;
      try {
        if ("navigate" in w && (await w.navigate(url))) return;
      } catch {}
      w.postMessage({ type: "jdatna:open", url });
    })().catch(() => self.clients.openWindow(url)),
  );
});
