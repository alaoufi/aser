"use client";
import { useEffect, useRef } from "react";
import { useSiteTexts } from "../session";

/**
 * تجاوز حد محاولات الدخول (قرار المالك 2026-11-25): رسالة منبثقة واضحة، تبقى بعد إغلاقها
 * رسالةً وزرًا في الصفحة. تفتح ما دام `open`.
 */
export function LimitDialog({
  open,
  busy,
  onRecover,
}: {
  open: boolean;
  busy: boolean;
  onRecover: () => void;
}) {
  const { tx, txb } = useSiteTexts();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal?.();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      className="order-alert login-limit"
      aria-labelledby="login-limit-title"
      aria-describedby="login-limit-text"
      onCancel={(event) => {
        event.preventDefault();
        dialog.current?.close();
      }}
    >
      <div className="order-alert-head">
        <span className="order-alert-mark" aria-hidden="true" />
        <h2 id="login-limit-title">{txb("login.limitTitle")}</h2>
      </div>
      <p id="login-limit-text" className="login-limit-text">
        {tx("login.limitBody")}
      </p>
      <div className="order-alert-actions">
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => {
            dialog.current?.close();
            onRecover();
          }}
        >
          {txb("login.limitRecover")}
        </button>
        <button
          type="button"
          className="button light"
          onClick={() => dialog.current?.close()}
        >
          {txb("login.limitClose")}
        </button>
      </div>
    </dialog>
  );
}
