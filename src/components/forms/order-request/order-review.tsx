"use client";
import { type ReactNode, useEffect, useRef } from "react";
import { useTx } from "@/components/site-texts";
import type { SessionUser } from "@/lib/types";
import { LoginForm, s } from "../shared";

/** عنوان يأخذ التركيز حين يظهر، ليقرأه القارئ الصوتي وينتقل إليه الجوال. */
function FocusHeading({ children }: { children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <h3 ref={heading} tabIndex={-1}>
      {children}
    </h3>
  );
}

/**
 * الزائر كتب طلبه كاملًا: يسجّل تسجيلًا ميسّرًا ويكمل طلبه دون أن يفقده (قرار المالك 2026-12-08).
 */
export function OrderSignup({
  name,
  onVerified,
  onBack,
}: {
  name: string;
  onVerified: (user: SessionUser) => void;
  onBack: () => void;
}) {
  const { tx, txb } = useTx();
  return (
    <section
      className={s.confirmation}
      aria-label={txb("order.signupTitle")}
      data-testid="order-signup"
    >
      <FocusHeading>{tx("order.signupTitle")}</FocusHeading>
      <p className={s.muted}>{tx("order.signupBody")}</p>
      <LoginForm quick={{ name }} onVerified={onVerified} />
      <button type="button" className={s.buttonSecondary} onClick={onBack}>
        {txb("order.signupBack")}
      </button>
    </section>
  );
}

/** الخطوة 2: مراجعة الطلب ثم تأكيد إرساله أو العودة لتعديله. */
export function OrderReview({
  summary,
  busy,
  onConfirm,
  onEdit,
}: {
  summary: ReactNode;
  busy: boolean;
  onConfirm: () => void;
  onEdit: () => void;
}) {
  const { tx, txb } = useTx();
  return (
    <section
      className={s.confirmation}
      aria-label={txb("x.orders.review.aria")}
    >
      <FocusHeading>{tx("x.orders.review.title")}</FocusHeading>
      {summary}
      <p className={s.muted}>{tx("x.orders.review.note")}</p>
      <div className={s.actions}>
        <button
          type="button"
          className={s.button}
          disabled={busy}
          onClick={onConfirm}
        >
          {busy
            ? txb("x.orders.review.sending")
            : txb("x.orders.review.confirm")}
        </button>
        <button
          type="button"
          className={s.buttonSecondary}
          disabled={busy}
          onClick={onEdit}
        >
          {txb("x.orders.review.edit")}
        </button>
      </div>
    </section>
  );
}
