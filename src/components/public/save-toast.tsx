"use client";
import { useEffect, useState } from "react";
import { SAVED_EVENT } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";

/** رسالة «✓ تم الحفظ» تظهر أسفل الشاشة بعد كل حفظ ناجح في أي مكان بالموقع. */
export function SaveToast() {
  const [text, setText] = useState("");
  const [tick, setTick] = useState(0);
  const saved = useTx().txb("x.widgets.saveToast.saved");
  useEffect(() => {
    const on = (e: Event) => {
      setText((e as CustomEvent<string>).detail || saved);
      setTick((t) => t + 1);
    };
    window.addEventListener(SAVED_EVENT, on);
    return () => window.removeEventListener(SAVED_EVENT, on);
  }, [saved]);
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
