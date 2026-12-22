"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, useSession } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";
import { Linkify } from "./linkify";

/**
 * نافذة «رسالة من الإدارة» في الموقع (طلب المالك 2026-12-18: «اهتم بنشره على المتصفحات بشكل قوي»):
 * أحدث رسالة إدارة لم يقرأها العضو تظهر له في أي صفحة يفتحها، فتصله ولو كان متصفحه بلا إذن إشعارات
 * أو فاته الإشعار. «لاحقًا» يخفيها في هذه الزيارة فقط، وفتحها يعلّمها مقروءة فلا تعود.
 * تُفحص عند الدخول، وعند وصول إشعار والموقع مفتوح، وعند العودة للصفحة.
 */
type Message = {
  id: string;
  title: string;
  body: string;
  image: string | null;
};
const LATER = "jdatna:admin-message-later";

function postponed(id: string) {
  try {
    return sessionStorage.getItem(LATER) === id;
  } catch {
    return false;
  }
}

export function AdminMessageAlert() {
  const { user } = useSession();
  const { txb } = useTx();
  const pathname = usePathname();
  const [m, setM] = useState<Message | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const check = useCallback(() => {
    api<{ message: Message | null }>("/api/notifications/messages/unread")
      .then((r) =>
        setM(r.message && !postponed(r.message.id) ? r.message : null),
      )
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!user) return;
    check();
    const onPush = (e: MessageEvent) => {
      if (e.data?.type === "jdatna:push") setTimeout(check, 800);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    navigator.serviceWorker?.addEventListener("message", onPush);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      navigator.serviceWorker?.removeEventListener("message", onPush);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user, check]);
  // صفحة الرسالة نفسها لا تُظهر النافذة.
  const show = Boolean(m && !pathname?.startsWith(`/notifications/m/${m.id}`));
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (show && !el.open) el.showModal?.();
    if (!show && el.open) el.close();
  }, [show]);
  function later() {
    if (m)
      try {
        sessionStorage.setItem(LATER, m.id);
      } catch {}
    setM(null);
  }
  if (!user) return null;
  return (
    <dialog
      ref={dialog}
      className="order-alert message-alert"
      aria-labelledby="admin-message-alert-title"
      onCancel={(event) => {
        event.preventDefault();
        later();
      }}
    >
      {m && (
        <>
          <div className="order-alert-head">
            <h2 id="admin-message-alert-title">{m.title}</h2>
          </div>
          {/* النص داخل حاشية النافذة نفسها، فلا يُقص طرفه على الجوال (بلاغ المالك 2026-12-22). */}
          <div className="message-alert-body">
            <p style={{ margin: "0 0 6px", color: "var(--muted)" }}>
              {txb("adminMsg.from")}
            </p>
            {m.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={m.image}
                alt=""
                style={{
                  width: "100%",
                  maxHeight: 220,
                  objectFit: "cover",
                  borderRadius: 12,
                }}
              />
            )}
            <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.7 }}>
              <Linkify text={m.body} />
            </p>
          </div>
          <div className="order-alert-actions">
            <Link
              href={`/notifications/m/${m.id}`}
              className="button"
              onClick={() => setM(null)}
            >
              {txb("adminMsg.popupRead")}
            </Link>
            <button type="button" className="button light" onClick={later}>
              {txb("adminMsg.popupLater")}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
