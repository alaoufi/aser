"use client";
import { useEffect, useState } from "react";
import {
  DELETED_DEFAULT,
  SAVED_DEFAULT,
  SAVED_EVENT,
  setApiFallbackError,
} from "@/components/forms/session";
import { useTx } from "@/components/site-texts";
import { siteTextDefaults, type SiteTextKey } from "@/lib/site-texts";

/** رسالة «✓ تم الحفظ» تظهر أسفل الشاشة بعد كل حفظ ناجح في أي مكان بالموقع. */
export function SaveToast() {
  const [text, setText] = useState("");
  const [tick, setTick] = useState(0);
  const { txb } = useTx();
  const saved = txb("x.widgets.saveToast.saved");
  const deleted = txb("x.misc.toast.deleted");
  const failed = txb("x.misc.api.fallbackError");
  // رسالة الخطأ العامة لطلبات api() من «نصوص الموقع» (هذا المكوّن حاضر في كل صفحة).
  const flood = txb("x.err.flood.api");
  const busy = txb("x.misc.api.busyError");
  useEffect(
    () => setApiFallbackError(failed, flood, busy),
    [failed, flood, busy],
  );
  useEffect(() => {
    const on = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      setText(
        detail === SAVED_DEFAULT
          ? saved
          : detail === DELETED_DEFAULT
            ? deleted
            : // مفتاح من «نصوص الموقع» (toast.*): رسالة بمعنى العملية بدل «تم الحفظ» (طلب المالك 2026-12-19).
              detail in siteTextDefaults
              ? txb(detail as SiteTextKey)
              : detail || saved,
      );
      setTick((t) => t + 1);
    };
    window.addEventListener(SAVED_EVENT, on);
    return () => window.removeEventListener(SAVED_EVENT, on);
  }, [saved, deleted, txb]);
  useEffect(() => {
    if (!text) return;
    const timer = window.setTimeout(() => setText(""), 2600);
    return () => window.clearTimeout(timer);
  }, [text, tick]);
  return (
    <div className="save-toast-region" aria-live="polite" aria-atomic="true">
      {text && (
        <p key={tick} className="save-toast">
          <span aria-hidden="true">✓</span> {text}
        </p>
      )}
    </div>
  );
}
