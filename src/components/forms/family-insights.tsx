"use client";
import { useEffect, useState } from "react";
import { api, s } from "./shared";
import { useTx } from "@/components/site-texts";

type Insights = {
  regionName: string | null;
  popular: { category: string; orders: number }[];
  opportunities: { category: string; orders: number; families: number }[];
  alsoBought: { category: string; customers: number }[];
};

/**
 * «طلب منطقتك» في لوحة الأسرة: ما يطلبه الناس في منطقتها، وفرص لأقسام عليها طلب وقليل من
 * يقدّمها، وما يطلبه عملاؤها من أسر أخرى. أرقام مجمّعة فقط (لا يظهر أقل من 3).
 */
export function FamilyInsightsCard() {
  const { tx, txb } = useTx();
  const [data, setData] = useState<Insights | null>(null);
  useEffect(() => {
    let active = true;
    api<{ insights: Insights | null }>("/api/producer/insights")
      .then((d) => active && setData(d.insights))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  if (!data) return null;
  const empty =
    !data.popular.length &&
    !data.opportunities.length &&
    !data.alsoBought.length;
  return (
    <section className={s.card} aria-labelledby="family-insights-title">
      <h2 id="family-insights-title">
        {data.regionName
          ? txb("x.familyProfile.insights.titleRegion", {
              region: data.regionName,
            })
          : txb("x.familyProfile.insights.title")}
      </h2>
      {empty ? (
        <p className={s.muted}>{tx("x.familyProfile.insights.empty")}</p>
      ) : (
        <>
          {data.popular.length > 0 && (
            <>
              <h3>{txb("x.familyProfile.insights.popularTitle")}</h3>
              <ul>
                {data.popular.map((p) => (
                  <li key={p.category}>
                    <strong>{p.category}</strong>:{" "}
                    {txb("x.familyProfile.insights.orders", {
                      orders: p.orders,
                    })}
                  </li>
                ))}
              </ul>
            </>
          )}
          {data.opportunities.length > 0 && (
            <>
              <h3>{txb("x.familyProfile.insights.oppTitle")}</h3>
              <p className={s.muted}>
                {tx("x.familyProfile.insights.oppHint")}
              </p>
              <ul>
                {data.opportunities.map((o) => (
                  <li key={o.category}>
                    <strong>{o.category}</strong>:{" "}
                    {txb("x.familyProfile.insights.oppOrders", {
                      orders: o.orders,
                    })}{" "}
                    {o.families
                      ? o.families === 1
                        ? txb("x.familyProfile.insights.oppFamiliesOne", {
                            count: o.families,
                          })
                        : txb("x.familyProfile.insights.oppFamiliesMany", {
                            count: o.families,
                          })
                      : txb("x.familyProfile.insights.oppNone")}
                  </li>
                ))}
              </ul>
            </>
          )}
          {data.alsoBought.length > 0 && (
            <>
              <h3>{txb("x.familyProfile.insights.alsoTitle")}</h3>
              <ul>
                {data.alsoBought.map((a) => (
                  <li key={a.category}>
                    <strong>{a.category}</strong>:{" "}
                    {txb("x.familyProfile.insights.alsoCount", {
                      count: a.customers,
                    })}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
