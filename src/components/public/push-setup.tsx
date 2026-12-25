"use client";
import { useEffect, useState } from "react";
import { api, showSaved, useSession } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";

const LATER = "jdatna:push-later";

function base64ToBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
const supported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;
const isIos = () =>
  typeof navigator !== "undefined" &&
  /iPhone|iPad|iPod/.test(navigator.userAgent);
/**
 * داخل تطبيق الآيفون (غلاف Capacitor يعرض jdtna.sa): تعليمات «أضف إلى الشاشة الرئيسية»
 * خاصة بالمتصفح ولا تنطبق هنا (مراجعة Apple 2.1). الإشعارات فيه بإضافة التطبيق (nativePush).
 */
const SOURCE = "jdatna:app-source";
export function inNativeApp() {
  if (typeof window === "undefined") return false;
  const cap = (
    window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }
  ).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  try {
    const source = new URLSearchParams(window.location.search).get("source");
    if (source === "ios") sessionStorage.setItem(SOURCE, source);
    return sessionStorage.getItem(SOURCE) === "ios";
  } catch {
    return false;
  }
}
/**
 * إضافة الإشعارات في تطبيق الآيفون (Capacitor PushNotifications): موجودة في التطبيق المنشور،
 * والموقع يصلها عبر window.Capacitor. بها يصير شريط «فعّل الإشعارات» في الآيفون كما في أندرويد.
 */
type NativePush = {
  checkPermissions(): Promise<{ receive: string }>;
  requestPermissions(): Promise<{ receive: string }>;
  register(): Promise<void>;
  addListener(
    event: string,
    listener: (data: never) => void,
  ): Promise<{ remove(): Promise<void> }> | { remove(): Promise<void> };
};
function nativePush(): NativePush | null {
  if (typeof window === "undefined") return null;
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { PushNotifications?: NativePush };
      };
    }
  ).Capacitor;
  return cap?.isNativePlatform?.() && cap.Plugins?.PushNotifications
    ? cap.Plugins.PushNotifications
    : null;
}
const APNS_TOKEN = "jdatna:apns-token";
let tapListening = false;
/**
 * الضغط على الإشعار يفتح رابطه (المحادثة أو الطلب) داخل التطبيق. يُسجَّل فور فتح التطبيق،
 * قبل معرفة الحساب والإذن، فلا يضيع ضغط وصل والتطبيق في الخلفية أو مغلق (طلب المالك 2026-11-29).
 */
export function listenNativeTaps() {
  const push = nativePush();
  if (!push || tapListening) return;
  tapListening = true;
  Promise.resolve(
    push.addListener("pushNotificationActionPerformed", ((a: {
      notification?: { data?: { url?: string } };
    }) => {
      const url = a.notification?.data?.url;
      if (
        url?.startsWith("/") &&
        !url.startsWith("//") &&
        !url.startsWith("/\\")
      )
        window.location.assign(url);
    }) as (data: never) => void),
  ).catch(() => {
    tapListening = false;
  });
}
let nativeListening = false;
/** يسجّل الجهاز عند Apple؛ الرمز يصل في حدث registration فيُربط بالحساب. */
async function registerNative(push: NativePush) {
  if (!nativeListening) {
    nativeListening = true;
    await push.addListener("registration", ((t: { value: string }) => {
      try {
        localStorage.setItem(APNS_TOKEN, t.value);
      } catch {}
      api("/api/push/apns", {
        method: "POST",
        body: JSON.stringify({ token: t.value }),
      }).catch(() => {});
    }) as (data: never) => void);
  }
  await push.register();
}
const installed = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true);

async function registration() {
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) =>
  Boolean(a) &&
  new Uint8Array(a as ArrayBuffer).length === b.length &&
  new Uint8Array(a as ArrayBuffer).every((v, i) => v === b[i]);

/**
 * يربط هذا الجهاز بإشعارات الحساب الحالي. اشتراك قديم بمفتاح غير مفتاح الخادم (أو `fresh`) يُلغى
 * ويُجدَّد، لأن الخدمة ترفض إشعاراته (2026-12-09).
 */
async function subscribe(fresh = false) {
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const { publicKey } = await api<{ publicKey: string }>("/api/push/key");
  const key = base64ToBytes(publicKey);
  let sub = await reg.pushManager.getSubscription();
  if (sub && (fresh || !sameKey(sub.options?.applicationServerKey, key))) {
    await api("/api/push/subscribe", {
      method: "DELETE",
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => {});
    await sub.unsubscribe().catch(() => false);
    sub = null;
  }
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
  }
  await api("/api/push/subscribe", {
    method: "POST",
    body: JSON.stringify(sub.toJSON()),
  });
}

/** عند الخروج: يوقف إشعارات الحساب على هذا الجهاز. */
export async function stopPushOnLogout() {
  try {
    const token = localStorage.getItem(APNS_TOKEN);
    if (token)
      await api("/api/push/apns", {
        method: "DELETE",
        body: JSON.stringify({ token }),
      }).catch(() => {});
    localStorage.removeItem(APNS_TOKEN);
  } catch {
    // الخروج يكمل حتى لو تعذر الإلغاء.
  }
  try {
    if (!supported()) return;
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await api("/api/push/subscribe", {
      method: "DELETE",
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => {});
    await sub.unsubscribe();
  } catch {
    // الخروج يكمل حتى لو تعذر الإلغاء.
  }
}

/** حالة الإشعارات على هذا الجهاز، لصندوق الإشعارات وزر الإشعار التجريبي. */
export type DevicePush =
  "on" | "off" | "denied" | "unsupported" | "ios-install";
export async function devicePushState(): Promise<DevicePush> {
  const push = nativePush();
  if (push) {
    const { receive } = await push.checkPermissions();
    return receive === "granted"
      ? "on"
      : receive === "denied"
        ? "denied"
        : "off";
  }
  if (!supported())
    return isIos() && !installed() ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "off";
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ? "on" : "off";
}
/** إعادة ربط الجهاز: اشتراك جديد بدل القديم (وفي الآيفون رمز جديد من Apple). */
export async function relinkDevicePush() {
  const push = nativePush();
  if (push) {
    await registerNative(push);
    return true;
  }
  if (!supported() || Notification.permission !== "granted") return false;
  await subscribe(true);
  return true;
}
/** آخر 16 حرفًا من اشتراك هذا الجهاز، ليُعرف في تقرير الأجهزة. */
export async function deviceTail() {
  if (!supported()) return "";
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription())?.endpoint.slice(-16) ?? "";
}
/** يطلب الإذن ويربط الجهاز بالحساب؛ يعيد هل صارت الإشعارات مفعّلة. */
export async function enableDevicePush() {
  const push = nativePush();
  if (push) {
    const { receive } = await push.requestPermissions();
    if (receive !== "granted") return false;
    await registerNative(push);
    return true;
  }
  if (!supported()) return false;
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return false;
  await subscribe();
  return true;
}

type Texts = {
  title: string;
  body: string;
  enable: string;
  later: string;
  ios: string;
};

/**
 * تثبيت الموقع كتطبيق وإشعارات الجوال: يسجل عامل الخدمة لكل زائر، ويعرض للمسجّل
 * شريط «فعّل الإشعارات» حتى تصله الرسائل والطلبات الجديدة والموقع مغلق.
 */
export function PushSetup({ texts }: { texts: Texts }) {
  const { user } = useSession();
  const { txb } = useTx();
  const [show, setShow] = useState<"" | "ask" | "ios">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    listenNativeTaps();
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator)
      registration().catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setShow("");
      return;
    }
    let later = false;
    try {
      later = Boolean(sessionStorage.getItem(LATER));
    } catch {}
    const push = nativePush();
    if (push) {
      // تطبيق الآيفون: الشريط نفسه كما في أندرويد، والإذن والرمز من Apple.
      push
        .checkPermissions()
        .then(({ receive }) => {
          if (receive === "granted") {
            registerNative(push).catch(() => {});
            setShow("");
          } else setShow(receive === "denied" || later ? "" : "ask");
        })
        .catch(() => setShow(""));
      return;
    }
    if (inNativeApp()) {
      setShow("");
      return;
    }
    if (!supported()) {
      // الآيفون: الإشعارات تعمل بعد إضافة الموقع للشاشة الرئيسية.
      setShow(isIos() && !installed() && !later ? "ios" : "");
      return;
    }
    if (Notification.permission === "granted") {
      // الجهاز مأذون: نحدّث ربطه بالحساب الحالي بصمت.
      subscribe().catch(() => {});
      setShow("");
      return;
    }
    setShow(Notification.permission === "default" && !later ? "ask" : "");
  }, [user?.id]);

  if (!show) return null;
  const dismiss = () => {
    try {
      sessionStorage.setItem(LATER, "1");
    } catch {}
    setShow("");
  };
  return (
    <aside className="push-bar" aria-label={texts.title}>
      <span className="push-bar-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path
            d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 20a2 2 0 004 0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <div className="push-bar-text">
        <strong>{texts.title}</strong>
        <span>{show === "ios" ? texts.ios : texts.body}</span>
        {error && <span role="alert">{error}</span>}
      </div>
      <div className="push-bar-actions">
        {show === "ask" && (
          <button
            type="button"
            className="button small"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                const push = nativePush();
                if (push) {
                  const { receive } = await push.requestPermissions();
                  if (receive === "granted") {
                    await registerNative(push);
                    setShow("");
                    // تأكيد بعد ربط الجهاز فعلًا (بلاغ المالك 2026-12-21: لا رسالة بعد التفعيل).
                    showSaved(txb("push.enabled"));
                  } else dismiss();
                  return;
                }
                const permission = await Notification.requestPermission();
                if (permission === "granted") {
                  await subscribe();
                  setShow("");
                  if ((await devicePushState()) === "on")
                    showSaved(txb("push.enabled"));
                  else setError(txb("x.widgets.push.enableFailed"));
                } else dismiss();
              } catch {
                setError(txb("x.widgets.push.enableFailed"));
              } finally {
                setBusy(false);
              }
            }}
          >
            {texts.enable}
          </button>
        )}
        <button type="button" className="button small light" onClick={dismiss}>
          {texts.later}
        </button>
      </div>
    </aside>
  );
}
