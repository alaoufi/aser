import { T } from "@/components/site-texts";
import { pageTitle } from "@/app/page-title";
import { textOf } from "@/app/text-of";
import { getSiteTexts } from "@/server/settings";
import type { Metadata } from "next";
import { AdSlot } from "@/components/public/ad-slot";
import Link from "next/link";
import { DISHES, dishPath } from "@/lib/dishes";
import { absoluteUrl, openGraph } from "@/lib/seo";
import { JsonLd } from "@/components/public/json-ld";
import { publicCategories } from "@/server/catalog";

export const dynamic = "force-dynamic";
const title = "الأكلات الشعبية السعودية — جريش ومرقوق وقرصان وكبسة";
const description =
  "دليل الأكلات الشعبية السعودية: جريش، قرصان، مرقوق، مطازيز، كبسة، معصوب، حنيني، كليجا، معمول وسمبوسة. تعرّف على كل أكلة واطلبها طبخ بيت من الأسر المنتجة.";
export async function generateMetadata(): Promise<Metadata> {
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
  return (
    <article className="wrap prose page-space dish-page">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "الأكلات الشعبية السعودية",
          itemListElement: DISHES.map((d, index) => ({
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
      <p className="lead">
        <T k="p.akalat.t3" />
      </p>
      <AdSlot placement="akalat_top" />
      <ul className="dish-list">
        {DISHES.map((d) => (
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
