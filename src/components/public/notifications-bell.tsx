"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, useSession } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";
import { onLive } from "@/components/forms/live";
import { chime } from "@/lib/chime";

type Item = {
  id: string;
  title: string;
  body: string;
  url: string;
  createdAt: string;
  read: boolean;
};

const ago = (iso: string, txb: ReturnType<typeof useTx>["txb"]) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 1) return txb("x.widgets.notif.now");
  if (m < 60) return txb("x.widgets.notif.minutesAgo", { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return txb("x.widgets.notif.hoursAgo", { n: h });
  return new Date(iso).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", {
    day: "numeric",
    month: "short",
  });
};

/**
 * رقم الإشعارات على أيقونة التطبيق في الجوال (إن دعمه الجهاز)، ويُمسح بقراءتها.
 * تطبيق أندرويد (TWA) لا يدعم setAppBadge، والجوال (سامسونج مثلًا) يعرض على الأيقونة عدد إشعاراته
 * الباقية في الشريط؛ فإذا قُرئ كل شيء داخل التطبيق تُزال إشعاراته من الشريط فيختفي الرقم
 * (ملاحظة المالك 2026-11-29: «رقم على أيقونة التطبيق ما يختفي مع أن كل الإشعارات مفتوحة»).
 */
function clearTrayNotifications() {
  try {
    navigator.serviceWorker
      ?.getRegistration()
      .then((reg) => reg?.getNotifications())
      .then((list) => {
        for (const n of list ?? []) n.close();
      })
      .catch(() => {});
  } catch {
    // اختياري.
  }
}

function appBadge(n: number) {
  const nav = navigator as Navigator & {
    setAppBadge?: (n: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (n > 0) nav.setAppBadge?.(n)?.catch(() => {});
    else {
      nav.clearAppBadge?.()?.catch(() => {});
      clearTrayNotifications();
    }
  } catch {
    // اختياري.
  }
}

/**
 * جرس «الإشعارات» في الرأس (قرار المالك 2026-11-27): عدد غير المقروء، وكل غير المقروء ثم آخر ثلاثة مقروءة
 * (2026-12-06)، ورابط «صندوق الإشعارات» لكل الإشعارات.
 * كل إشعار يصل للجوال يُحفظ هنا، فيجده العضو بعد أن يختفي من شريط الجوال.
 */
export function NotificationsBell() {
  const { user } = useSession();
  const { txb } = useTx();
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const box = useRef<HTMLDetailsElement>(null);
  // آخر عدد غير مقروء: زيادته بعد أول تحميل = إشعار جديد، فتُصدر نغمة (طلب المالك 2026-12-09).
  const known = useRef<number | null>(null);
  const load = useCallback(async () => {
    try {
      const d = await api<{ items: Item[]; unread: number }>(
        "/api/notifications",
      );
      if (known.current !== null && d.unread > known.current) chime();
      known.current = d.unread;
      setItems(d.items);
      setUnread(d.unread);
      appBadge(d.unread);
    } catch {
      // انقطاع مؤقت.
    }
  }, []);
  useEffect(() => {
    if (!user) return;
    load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 60_000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    // إشعار وصل والموقع مفتوح: يظهر في الجرس فورًا.
    const onPush = (e: MessageEvent) => {
      if (e.data?.type === "jdatna:push") setTimeout(load, 800);
    };
    navigator.serviceWorker?.addEventListener("message", onPush);
    // رسالة أو حدث لحظي: قد يصحبه إشعار، فيُحدَّث الجرس دون انتظار الدقيقة.
    const off = onLive((e) => {
      if (e.type === "message" || e.type === "sync") setTimeout(load, 800);
    });
    const outside = (e: PointerEvent) => {
      if (box.current?.open && !box.current.contains(e.target as Node))
        box.current.open = false;
    };
    document.addEventListener("pointerdown", outside);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
      navigator.serviceWorker?.removeEventListener("message", onPush);
      off();
      document.removeEventListener("pointerdown", outside);
    };
  }, [user, load]);
  if (!user) return null;
  const read = async (body: { read: string }) => {
    try {
      const d = await api<{ items: Item[]; unread: number }>(
        "/api/notifications",
        { method: "POST", body: JSON.stringify(body), saved: false },
      );
      known.current = d.unread;
      setItems(d.items);
      setUnread(d.unread);
      appBadge(d.unread);
    } catch {
      // يُعاد في التحميل التالي.
    }
  };
  return (
    <details className="notif-bell" ref={box}>
      <summary
        aria-label={
          unread ? txb("notif.labelCount", { n: unread }) : txb("notif.label")
        }
      >
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && (
          <span className="notif-count" aria-hidden="true">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </summary>
      <div
        className="notif-panel"
        role="dialog"
        aria-label={txb("notif.label")}
      >
        <div className="notif-head">
          <strong>{txb("notif.label")}</strong>
          {unread > 0 && (
            <button
              type="button"
              data-keep-open
              onClick={() => read({ read: "all" })}
            >
              {txb("notif.readAll")}
            </button>
          )}
        </div>
        {!items.length ? (
          <p className="notif-empty">{txb("notif.empty")}</p>
        ) : (
          <ul>
            {items.map((n) => (
              <li key={n.id} className={n.read ? "" : "is-unread"}>
                <Link
                  href={n.url}
                  onClick={() => {
                    if (!n.read) read({ read: n.id });
                    if (box.current) box.current.open = false;
                  }}
                >
                  <strong>{n.title}</strong>
                  {n.body && <span>{n.body}</span>}
                  <small>{ago(n.createdAt, txb)}</small>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link
          className="notif-all"
          href="/notifications"
          onClick={() => {
            if (box.current) box.current.open = false;
          }}
        >
          {txb("notif.boxLink")}
        </Link>
      </div>
    </details>
  );
}
