"use client";
import { useState } from "react";
import type { SessionUser } from "@/lib/types";
import s from "../account.module.css";
import { useSiteTexts } from "../session";

/**
 * بعد التسجيل (قرار المالك 2026-11-26): «تم التسجيل» ثم «إتمام التسجيل» أو «لاحقًا».
 * الإتمام يكمل إلى صفحة الأسرة أو المندوب إن سجّل بنيتها، وإلا يُسأل: أسرة أم عميل.
 */
export function SignupDone({
  user,
  intent,
  register,
  onVerified,
}: {
  user: SessionUser;
  intent: string;
  /** من صفحة تسجيل الأسرة: يكمل نموذج الأسرة مباشرة. */
  register: boolean;
  onVerified?: (user: SessionUser) => void;
}) {
  const { tx, txb } = useSiteTexts();
  const [completing, setCompleting] = useState(false);
  const go = (path: string) => window.location.assign(path);
  return (
    <section
      className={s.card}
      aria-labelledby="signup-done-title"
      data-testid="signup-done"
    >
      <h1 id="signup-done-title">{txb("signup.doneTitle")}</h1>
      <p>{tx(completing ? "signup.chooseBody" : "signup.doneBody")}</p>
      <div className={s.actions}>
        {!completing ? (
          <>
            <button
              type="button"
              className={s.button}
              onClick={() =>
                register && onVerified
                  ? onVerified(user)
                  : intent === "family"
                    ? go("/register")
                    : intent === "courier"
                      ? go("/courier")
                      : setCompleting(true)
              }
            >
              {txb("signup.complete")}
            </button>
            <button
              type="button"
              className={s.buttonSecondary}
              onClick={() => (onVerified ? onVerified(user) : go("/"))}
            >
              {txb("signup.later")}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className={s.button}
              onClick={() => go("/register")}
            >
              {txb("signup.asFamily")}
            </button>
            <button
              type="button"
              className={s.button}
              onClick={() => go("/me")}
            >
              {txb("signup.asCustomer")}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
