"use client";
import { useEffect, useRef } from "react";
import s from "./account.module.css";

/** رسالة خطأ (تأخذ التركيز ليقرأها القارئ الصوتي) أو نجاح. */
export function Message({
  error,
  success,
}: {
  error?: string;
  success?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) ref.current?.focus();
  }, [error]);
  return (
    <>
      {error && (
        <div ref={ref} tabIndex={-1} role="alert" className={s.error}>
          {error}
        </div>
      )}
      {success && (
        <p role="status" className={s.notice}>
          {success}
        </p>
      )}
    </>
  );
}
