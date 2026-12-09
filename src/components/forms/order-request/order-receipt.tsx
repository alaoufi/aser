"use client";
import { type ReactNode, useEffect, useRef } from "react";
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
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div role="status" className={s.confirmation}>
      <h3 ref={heading} tabIndex={-1}>
        <span aria-hidden="true">✓</span> تم إرسال طلبك للأسرة المنتجة
      </h3>
      <p>
        رقم الطلب: <bdi dir="ltr">{id.slice(0, 8)}</bdi>
      </p>
      <p>اذكر رقم الطلب عند التواصل مع الأسرة المنتجة.</p>
      {summary}
      <h4>الخطوة التالية</h4>
      <p>
        ستراجع الأسرة المنتجة طلبك وتتواصل معك على جوالك لتأكيد التوفر والسعر
        والاستلام. السداد والاتفاق خارج الموقع.
      </p>
      {contact && (
        <>
          <p>للاستعجال أو الاستفسار تواصل مع الأسرة المنتجة مباشرة:</p>
          {contact}
        </>
      )}
      {signedIn ? (
        <p>
          <a href="/orders">تابع حالة طلبك من «طلباتي» ←</a>
        </p>
      ) : (
        <p className={s.muted}>
          طلب الضيف لا يظهر في سجل حساب. احتفظ برقم المرجع، أو{" "}
          <a href="/login">أنشئ حسابًا</a> لمتابعة طلباتك القادمة.
        </p>
      )}
      {producerSlug && (
        <p>
          <a href={`/producers/${producerSlug}`}>صفحة الأسرة المنتجة ←</a>
        </p>
      )}
    </div>
  );
}
