import { REGION_COOKIE } from "@/lib/region-cookie";
import { LiveSearchForm } from "@/components/public/live-search-form";
import { PageShare } from "@/components/public/page-share";
import { T } from "@/components/site-texts";
import { textOf } from "@/app/text-of";
import { getSiteTexts } from "@/server/settings";
import { LocationFields } from "@/components/public/location-fields";
import { AdSlot } from "@/components/public/ad-slot";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getCities, regionalProducers } from "@/server/catalog";
import { EmptyState, ProducerCard } from "@/components/public/ui";
import { pageTitle } from "@/app/page-title";
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.producers"),
    description: await pageTitle("seo.producers.description"),
    alternates: { canonical: "/producers" },
  };
}
export const dynamic = "force-dynamic";
export default async function Producers({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const city = typeof params.city === "string" ? params.city : "";
  // النطاق: المنطقة في الرابط، وإلا المحفوظة في الجهاز (مثل الرئيسية و«طبخات اليوم»).
  const saved = (await cookies()).get(REGION_COOKIE)?.value ?? "";
  const region = typeof params.region === "string" ? params.region : saved;
  const [cities, { local: producers, nationwide }, texts] = await Promise.all([
    getCities(),
    regionalProducers({ q, city, region }),
    getSiteTexts(),
  ]);
  const txb = textOf(texts);
  const scopeName =
    cities.find((c) => c.id === city)?.name ??
    cities.find((c) => c.regionId === region)?.regionName ??
    "";
  return (
    <div className="wrap page-space">
      <div className="page-intro">
        <p className="eyebrow">
          <T k="p.producers.t1" />
        </p>
        <h1>
          <T k="p.producers.t2" />
        </h1>
        <PageShare page="producers" />
        <p>
          <T k="p.producers.t3" />
        </p>
      </div>
      <AdSlot placement="producers_top" />
      <LiveSearchForm
        className="filter-bar compact"
        action="/producers"
        autoComplete="off"
        role="search"
      >
        <label>
          <T k="x.pages.producers.nameLabel" />
          <input
            type="search"
            name="q"
            autoComplete="off"
            defaultValue={q}
            placeholder={txb("x.pages.producers.namePlaceholder")}
          />
        </label>
        <LocationFields
          key={`${region}:${city}`}
          cities={cities}
          defaultRegion={region}
          defaultCity={city}
        />
      </LiveSearchForm>
      {scopeName && (
        <div className="results-heading">
          <h2>
            <T
              k="x.pages.producers.countInScope"
              vars={{ count: producers.length, scope: scopeName }}
            />
          </h2>
        </div>
      )}
      {producers.length ? (
        <div className="producer-grid">
          {producers.map((p) => (
            <ProducerCard key={p.id} producer={p} />
          ))}
        </div>
      ) : (
        <EmptyState
          title={txb("x.pages.producers.emptyTitle")}
          text={
            scopeName
              ? txb("x.pages.producers.emptyTextScoped", { scope: scopeName })
              : txb("x.pages.producers.emptyText")
          }
        />
      )}
      {nationwide.length > 0 && (
        <section
          aria-label={txb("x.pages.producers.nationwideAria")}
          className="nationwide"
        >
          <div className="results-heading">
            <h2>
              <T
                k="x.pages.producers.nationwideTitle"
                vars={{ count: nationwide.length }}
              />
            </h2>
          </div>
          <div className="producer-grid">
            {nationwide.map((p) => (
              <ProducerCard key={p.id} producer={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
