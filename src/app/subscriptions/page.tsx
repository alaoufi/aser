import { REGION_COOKIE } from "@/lib/region-cookie";
import { PageShare } from "@/components/public/page-share";
import { T } from "@/components/site-texts";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { getCities } from "@/server/catalog";
import { getSiteTexts } from "@/server/settings";
import {
  subscriptionFamilies,
  planLabels,
  mealLabels,
} from "@/server/subscriptions";
import { RegionPicker } from "@/components/public/region-picker";
import { regionsOf } from "@/components/public/today-table";
import { Stars } from "@/components/public/stars";
import { EmptyState } from "@/components/public/ui";
import { SubscriptionRequest } from "@/components/forms/subscriptions";
import { openGraph } from "@/lib/seo";
import { pageTitle } from "@/app/page-title";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.subscriptions"),
    description: await pageTitle("seo.subscriptions.description"),
    alternates: { canonical: "/subscriptions" },
    openGraph: openGraph({
      title: await pageTitle("seo.subscriptions.shareTitle"),
      url: "/subscriptions",
    }),
  };
}

/** «الاشتراكات»: أسر منطقة العميل التي تقبل الاشتراك، ولكل أسرة «طلب اشتراك». */
export default async function Subscriptions({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const saved = (await cookies()).get(REGION_COOKIE)?.value ?? "";
  const region = typeof params.region === "string" ? params.region : saved;
  const [cities, families, texts] = await Promise.all([
    getCities(),
    subscriptionFamilies({ region }),
    getSiteTexts(),
  ]);
  const regions = regionsOf(cities);
  return (
    <div className="wrap page-space">
      <div className="page-intro">
        <p className="eyebrow">
          <T k="p.subs.t1" />
        </p>
        <h1>
          <T k="p.subs.t2" />
        </h1>
        <PageShare page="subscriptions" />
        <p>
          <T k="p.subs.t3" />
        </p>
      </div>
      <p>
        <Link href="/my-subscriptions" className="text-link">
          <T k="p.subs.t4" />
        </Link>
      </p>
      <div className="browse-scope">
        <RegionPicker regions={regions} value={region} path="/subscriptions" />
      </div>
      {families.length === 0 ? (
        <EmptyState
          title={
            texts["x.subs.page.emptyTitle"] ||
            "لا توجد أسر تقبل الاشتراكات في منطقتك الآن"
          }
          text={
            texts["x.subs.page.emptyText"] || "جرّب منطقة أخرى، أو عد قريبًا."
          }
        />
      ) : (
        <ul
          className="subscription-list"
          aria-label={texts["x.subs.page.listAria"] || "أسر تقبل الاشتراكات"}
        >
          {families.map((f) => (
            <li key={f.id} className="subscription-card">
              <h2>
                <Link href={`/producers/${f.slug}`}>{f.name}</Link>
              </h2>
              <p className="muted">
                {f.cityName} · {f.regionName}
              </p>
              <Stars value={f.ratingAverage} count={f.ratingCount} size={14} />
              <p className="subscription-tags">
                {f.plans.map((p) => (
                  <span key={p}>
                    {texts[`x.subs.plan.${p}`] || planLabels[p]}
                  </span>
                ))}
              </p>
              <p>
                {f.meals
                  .map((m) => texts[`x.subs.meal.${m}`] || mealLabels[m])
                  .join(" · ")}
                {" · "}
                {f.delivery
                  ? texts["x.subs.common.withDelivery"] || "مع التوصيل"
                  : texts["x.subs.common.pickup"] || "استلام"}
              </p>
              {f.notes && <p className="muted">{f.notes}</p>}
              {f.menu.length > 0 && (
                <dl className="subscription-menu">
                  {f.meals.map((m) => {
                    const dishes = f.menu.filter((x) => x.meal === m);
                    return dishes.length ? (
                      <div key={m}>
                        <dt>{texts[`x.subs.meal.${m}`] || mealLabels[m]}</dt>
                        <dd>{dishes.map((x) => x.name).join("، ")}</dd>
                      </div>
                    ) : null;
                  })}
                </dl>
              )}
              <SubscriptionRequest
                family={f.slug}
                familyName={f.name}
                plans={f.plans}
                meals={f.meals}
                delivery={f.delivery}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
