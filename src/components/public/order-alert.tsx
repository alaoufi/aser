"use client";
import { chime } from "@/lib/chime";
import { T, useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, useSession } from "@/components/forms/session";

type Alert = {
  id: string;
  productName: string;
  name: string;
  quantity: number;
  unit: string;
  meal: string;
  startDate: string;
};
const meals: Record<string, SiteTextKey | undefined> = {
  breakfast: "x.subs.meal.breakfast",
  lunch: "x.subs.meal.lunch",
  dinner: "x.subs.meal.dinner",
  occasion: "x.subs.orderAlert.mealOccasion",
};
const POLL_MS = 30_000;
export const ORDERS_CHANGED = "jdatna:orders-changed";

/** رسالة منبثقة «لديك طلب جديد» لحساب الأسرة المنتجة، تتحدث كل 30 ثانية أثناء فتح الموقع. */
export function OrderAlert() {
  const { user } = useSession();
  const { tx, txb } = useTx();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const shown = useRef(new Set<string>());
  const isProducer = user?.role === "producer";

  const check = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const result = await api<{ alerts: Alert[]; pending: number }>(
        "/api/producer/orders/alerts",
      );
      const fresh = result.alerts.filter((a) => !shown.current.has(a.id));
      setAlerts(result.alerts);
      if (fresh.length) {
        for (const a of fresh) shown.current.add(a.id);
        window.dispatchEvent(new Event(ORDERS_CHANGED));
        chime([660, 880]);
      }
    } catch {
      // انقطاع مؤقت أو انتهاء الجلسة: نعيد المحاولة في الدورة التالية.
    }
  }, []);

  useEffect(() => {
    if (!isProducer) return;
    check();
    const timer = window.setInterval(check, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isProducer, check]);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (alerts.length && !el.open) el.showModal?.();
    if (!alerts.length && el.open) el.close();
  }, [alerts]);

  // عدد الطلبات الجديدة أول عنوان التبويب. يُعاد وضعه إن غيّر الموقع العنوان بعده (الانتقال لصفحة
  // أخرى، أو وصول عنوان الصفحة متأخرًا مع شاشة الانتقال 9.19.1.8)، وكان يضيع قبل ذلك.
  useEffect(() => {
    const apply = () => {
      const base = document.title.replace(/^\(\d+\) /, "");
      const next = alerts.length ? `(${alerts.length}) ${base}` : base;
      if (document.title !== next) document.title = next;
    };
    apply();
    if (!alerts.length) return;
    const watch = new MutationObserver(apply);
    watch.observe(document.head, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    return () => watch.disconnect();
  }, [alerts.length]);

  async function acknowledge() {
    const ids = alerts.map((a) => a.id);
    setAlerts([]);
    if (!ids.length) return;
    await api("/api/producer/orders/alerts", {
      method: "POST",
      body: JSON.stringify({ ids }),
    }).catch(() => {});
    window.dispatchEvent(new Event(ORDERS_CHANGED));
  }

  if (!isProducer) return null;
  const count = alerts.length;
  const mealName = (meal: string) => {
    const key = meals[meal];
    return key ? txb(key) : meal;
  };
  return (
    <dialog
      ref={dialog}
      className="order-alert"
      aria-labelledby="order-alert-title"
      onCancel={(event) => {
        event.preventDefault();
        acknowledge();
      }}
    >
      <div className="order-alert-head">
        <span className="order-alert-mark" aria-hidden="true" />
        <h2 id="order-alert-title">
          {count > 1
            ? txb("x.subs.orderAlert.titleMany", { count })
            : txb("x.subs.orderAlert.titleOne")}
        </h2>
      </div>
      <ul className="order-alert-list">
        {alerts.slice(0, 3).map((a) => (
          <li key={a.id}>
            <strong>{a.productName}</strong>
            <span>
              {a.name} — {a.quantity} {a.unit}،{" "}
              {a.meal ? `${mealName(a.meal)}، ` : ""}
              {tx("x.subs.common.from")} <bdi>{a.startDate}</bdi>
            </span>
          </li>
        ))}
      </ul>
      {count > 3 && (
        <p className="order-alert-more">
          {tx("x.subs.orderAlert.more", { count: count - 3 })}
        </p>
      )}
      <div className="order-alert-actions">
        <Link
          href="/dashboard/orders"
          className="button"
          onClick={() => acknowledge()}
        >
          <T k="c.orderAlert.t1" />
        </Link>
        <button type="button" className="button light" onClick={acknowledge}>
          <T k="c.orderAlert.t2" />
        </button>
      </div>
    </dialog>
  );
}
