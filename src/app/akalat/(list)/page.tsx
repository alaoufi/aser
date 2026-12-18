import { T } from "@/components/site-texts";
import { PageShare } from "@/components/public/page-share";
import { pageTitle } from "@/app/page-title";
import { textOf } from "@/app/text-of";
import { getSiteTexts } from "@/server/settings";
import type { Metadata } from "next";
import { AdSlot } from "@/components/public/ad-slot";
import Link from "next/link";
import { dishesWith, dishPath } from "@/lib/dishes";
import { absoluteUrl, openGraph } from "@/lib/seo";
import { JsonLd } from "@/components/public/json-ld";
import { publicCategories } from "@/server/catalog";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const title = await pageTitle("seo.akalat.share");
  const description = await pageTitle("seo.akalat.description");
  return {
    title: await pageTitle("x.misc.title.akalat"),
    description,
    alternates: { canonical: "/akalat" },
    openGraph: openGraph({ title, description, url: "/akalat" }),
  };
}

/** الصفحة الجامعة للأكلات الشعبية: كل أكلة بصفحتها، ثم أقسام المنتجات المعروضة. */
export default async function Dishes() {
  const categories = (await publicCategories()).filter((c) => !c.parentId);
  const txb = textOf(await getSiteTexts());
  const dishes = dishesWith(txb);
  return (
    <article className="wrap prose page-space dish-page">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: txb("p.akalat.t2"),
          itemListElement: dishes.map((d, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: d.name,
            url: absoluteUrl(dishPath(d)),
          })),
        }}
      />
      <p className="eyebrow">
        <T k="p.akalat.t1" />
      </p>
      <h1>
        <T k="p.akalat.t2" />
      </h1>
      <PageShare page="akalat" />
      <p className="lead">
        <T k="p.akalat.t3" />
      </p>
      <AdSlot placement="akalat_top" />
      <ul className="dish-list">
        {dishes.map((d) => (
          <li key={d.slug}>
            <Link href={dishPath(d)}>
              <span className="dish-list-kind">{d.kind}</span>
              <strong>{d.name}</strong>
              <span>{d.lead}</span>
            </Link>
          </li>
        ))}
      </ul>
      {categories.length > 0 && (
        <nav
          className="dish-more"
          aria-label={txb("x.pages.akalat.categoriesAria")}
        >
          <h2>
            <T k="p.akalat.t4" />
          </h2>
          <p>
            {categories.map((c) => (
              <Link
                key={c.id}
                href={`/browse?category=${encodeURIComponent(c.id)}`}
                prefetch={false}
              >
                {c.name}
              </Link>
            ))}
          </p>
        </nav>
      )}
      <div className="dish-actions">
        <Link className="button" href="/browse">
          <T k="p.akalat.t5" />
        </Link>
        <Link className="button secondary" href="/producers">
          <T k="p.akalat.t6" />
        </Link>
      </div>
    </article>
  );
}
