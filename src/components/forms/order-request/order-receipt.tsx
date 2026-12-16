"use client";
import { type ReactNode, useEffect, useRef } from "react";
import { useTx } from "@/components/site-texts";
import { s } from "../shared";

/** إيصال الطلب بعد إرساله: رقمه وملخصه والخطوة التالية. */
export function OrderReceipt({
  id,
  summary,
  contact,
  signedIn,
  producerSlug,
}: {
  id: string;
  summary: ReactNode;
  /** أزرار التواصل مع الأسرة إن كان لها جوال أو واتساب. */
  contact: ReactNode;
  signedIn: boolean;
  producerSlug?: string;
}) {
  const { tx, txb } = useTx();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div role="status" className={s.confirmation}>
      <h3 ref={heading} tabIndex={-1}>
        <span aria-hidden="true">✓</span> {tx("x.orders.receipt.title")}
      </h3>
      <p>
        {tx("x.orders.receipt.number")} <bdi dir="ltr">{id.slice(0, 8)}</bdi>
      </p>
      <p>{tx("x.orders.receipt.mention")}</p>
      {summary}
      <h4>{tx("x.orders.receipt.nextTitle")}</h4>
      <p>{tx("x.orders.receipt.nextBody")}</p>
      {contact && (
        <>
          <p>{tx("x.orders.receipt.contact")}</p>
          {contact}
        </>
      )}
      {signedIn ? (
        <p>
          <a href="/orders">{txb("x.orders.receipt.track")}</a>
        </p>
      ) : (
        <p className={s.muted}>
          {tx("x.orders.receipt.guestBefore")}{" "}
          <a href="/login">{txb("x.orders.receipt.guestLink")}</a>{" "}
          {tx("x.orders.receipt.guestAfter")}
        </p>
      )}
      {producerSlug && (
        <p>
          <a href={`/producers/${producerSlug}`}>
            {txb("x.orders.receipt.familyPage")}
          </a>
        </p>
      )}
    </div>
  );
}
