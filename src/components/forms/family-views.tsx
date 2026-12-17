"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AccountShell, Guard, Message, api, s, useSession } from "./shared";
import v from "./family-views.module.css";
import { useTx } from "@/components/site-texts";

type Data = {
  slug: string;
  public: boolean;
  pageViews: number;
  productsViews: number;
  products: { id: string; name: string; visible: boolean; views: number }[];
};
const num = (n: number) => n.toLocaleString("en-US");

/**
 * لوحة الأسرة ← «المشاهدات»: مشاهدات صفحة الأسرة، وإجمالي مشاهدات منتجاتها، وعدد كل منتج.
 * كل فتح للصفحة مشاهدة (2026-12-17)، ولا تُحسب زيارة الأسرة لصفحاتها ولا محركات البحث.
 */
function FamilyViews() {
  const { tx, txb } = useTx();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Data>("/api/producer/views")
      .then(setData)
      .catch((e) => setError((e as Error).message));
  }, []);
  const top = Math.max(1, ...(data?.products ?? []).map((p) => p.views));
  return (
    <>
      <Message error={error} />
      {!data && !error && (
        <p role="status">{txb("x.familyProfile.views.loading")}</p>
      )}
      {data && (
        <>
          <ul
            className={v.cards}
            aria-label={txb("x.familyProfile.views.summaryLabel")}
          >
            <li>
              <strong>{num(data.pageViews)}</strong>
              <span>{tx("x.familyProfile.views.pageViews")}</span>
            </li>
            <li>
              <strong>{num(data.productsViews)}</strong>
              <span>{tx("x.familyProfile.views.productsViews")}</span>
            </li>
            <li>
              <strong>{num(data.pageViews + data.productsViews)}</strong>
              <span>{tx("x.familyProfile.views.total")}</span>
            </li>
          </ul>
          <h2>{txb("x.familyProfile.views.perProduct")}</h2>
          {data.products.length ? (
            <ol
              className={v.list}
              aria-label={txb("x.familyProfile.views.listLabel")}
            >
              {data.products.map((p) => (
                <li key={p.id}>
                  <span>
                    <Link href={`/products/${p.id}`}>{p.name}</Link>
                    {!p.visible && (
                      <small className={v.hidden}>
                        {" "}
                        {txb("x.familyProfile.views.hidden")}
                      </small>
                    )}
                  </span>
                  <b>
                    {txb("x.familyProfile.views.count", {
                      count: num(p.views),
                    })}
                  </b>
                  <i
                    style={{ width: `${(p.views / top) * 100}%` }}
                    aria-hidden="true"
                  />
                </li>
              ))}
            </ol>
          ) : (
            <p className={s.muted}>
              {tx("x.familyProfile.views.empty")}{" "}
              <Link href="/dashboard/products">
                {txb("x.familyProfile.views.addProduct")}
              </Link>
            </p>
          )}
          <p className={s.muted}>
            {tx("x.familyProfile.views.note")}{" "}
            {data.public
              ? tx("x.familyProfile.views.public")
              : tx("x.familyProfile.views.private")}{" "}
            <Link href={`/producers/${data.slug}`}>
              {txb("x.familyProfile.views.myPage")}
            </Link>
          </p>
        </>
      )}
    </>
  );
}

export function FamilyViewsPage() {
  const session = useSession();
  const { txb } = useTx();
  return (
    <AccountShell>
      <h1>{txb("x.familyProfile.views.title")}</h1>
      <Guard {...session} />
      {session.user && <FamilyViews />}
    </AccountShell>
  );
}
