"use client";
import { useEffect, useRef, useState } from "react";
import { useTx } from "@/components/site-texts";

/**
 * تأكيد داخل الصفحة بتصميم الموقع بدل نافذة المتصفح العامة «يعرض موقع jdtna.sa» (طلب المالك 2026-12-19:
 * «أي حذف يجب أن يكون برسائل تأكيدية»). askConfirm(نص) تعيد وعدًا بنعم أو لا، ويعرضها ConfirmHost مرة
 * واحدة في الصفحة. danger: زر أحمر بكلمة «نعم، احذف».
 */
type Ask = {
  text: string;
  danger?: boolean;
  yes?: string;
  resolve: (ok: boolean) => void;
};
const EVENT = "jdatna:confirm";

export function askConfirm(
  text: string,
  options: { danger?: boolean; yes?: string } = {},
): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  return new Promise((resolve) =>
    window.dispatchEvent(
      new CustomEvent<Ask>(EVENT, { detail: { text, ...options, resolve } }),
    ),
  );
}

export function ConfirmHost() {
  const { txb } = useTx();
  const [ask, setAsk] = useState<Ask | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const on = (e: Event) => {
      const next = (e as CustomEvent<Ask>).detail;
      // سؤال جديد قبل جواب السابق: السابق «لا».
      setAsk((prev) => {
        prev?.resolve(false);
        return next;
      });
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (ask && !d.open) {
      d.showModal();
      yes.current?.focus();
    } else if (!ask && d.open) d.close();
  }, [ask]);
  const answer = (ok: boolean) => {
    ask?.resolve(ok);
    setAsk(null);
  };
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: لوحة المفاتيح تتراجع بزر Esc (onCancel)، والضغط للخلفية فقط
    <dialog
      ref={dialog}
      className="confirm-dialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-text"
      onCancel={(e) => {
        e.preventDefault();
        answer(false);
      }}
      onClick={(e) => {
        // الضغط خارج المربع = تراجع.
        if (e.target === e.currentTarget) answer(false);
      }}
    >
      {ask && (
        <div className="confirm-box">
          <h2 id="confirm-title">
            {txb(ask.danger ? "confirm.titleDelete" : "confirm.title")}
          </h2>
          <p id="confirm-text">{ask.text}</p>
          <div className="confirm-actions">
            <button
              ref={yes}
              type="button"
              className={`button${ask.danger ? " danger" : ""}`}
              onClick={() => answer(true)}
            >
              {ask.yes ?? txb(ask.danger ? "confirm.yesDelete" : "confirm.yes")}
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => answer(false)}
            >
              {txb("confirm.cancel")}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
