import { T } from "@/components/site-texts";
import { PageShare } from "@/components/public/page-share";
import { pageTitle } from "@/app/page-title";
import { textOf } from "@/app/text-of";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dishesWith, dishPath, findDish } from "@/lib/dishes";
import { absoluteUrl, excerpt, openGraph } from "@/lib/seo";
import { JsonLd } from "@/components/public/json-ld";
import { ProductCard } from "@/components/public/ui";
import { searchProducts } from "@/server/catalog";
import { getSiteTexts } from "@/server/settings";
import { productStatusLabels } from "@/lib/site-texts";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = findDish((await params).slug);
  if (!found) return { title: await pageTitle("x.misc.title.dishMissing") };
  const dish = dishesWith(textOf(await getSiteTexts())).find(
    (d) => d.slug === found.slug,
  )!;
  const title = await pageTitle("seo.dish.share", { name: dish.name });
  const description = excerpt(
    await pageTitle("seo.dish.description", {
      lead: dish.lead,
      name: dish.name,
    }),
  );
  return {
    title: await pageTitle("x.misc.title.dish", { name: dish.name }),
    description,
    alternates: { canonical: dishPath(dish) },
    openGraph: openGraph({ title, description, url: dishPath(dish) }),
  };
}

/** صفحة أكلة شعبية: تعريفها ومكوناتها ومناسبتها، ثم منتجات الأسر المنتجة منها. */
export default async function DishPage({ params }: Props) {
  const found = findDish((await params).slug);
  if (!found) notFound();
  const [products, texts] = await Promise.all([
    searchProducts({ q: found.search }),
    getSiteTexts(),
  ]);
  const txb = textOf(texts);
  // نصوص الأكلات من «نصوص الموقع» (طلب المالك 2026-12-18).
  const all = dishesWith(txb);
  const dish = all.find((d) => d.slug === found.slug)!;
  const others = all.filter((d) => d.slug !== dish.slug);
  return (
    <article className="wrap prose page-space dish-page">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { name: txb("p.layout.t2"), path: "/" },
            { name: txb("p.akalatOne.t2"), path: "/akalat" },
            { name: dish.name, path: dishPath(dish) },
          ].map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: item.name,
            item: absoluteUrl(item.path),
          })),
        }}
      />
      <nav
        className="dish-crumbs"
        aria-label={txb("x.pages.akalatOne.crumbsAria")}
      >
        <Link href="/">
          <T k="p.akalatOne.t1" />
        </Link>
        <span aria-hidden="true">‹</span>
        <Link href="/akalat">
          <T k="p.akalatOne.t2" />
        </Link>
        <span aria-hidden="true">‹</span>
        <span aria-current="page">{dish.name}</span>
      </nav>
      <p className="eyebrow">
        {dish.kind} · {dish.home}
      </p>
      <h1>{dish.name}</h1>
      <PageShare page="dish" title={dish.name} />
      <p className="lead">{dish.lead}</p>
      <section>
        <h2>
          <T k="x.pages.akalatOne.whatTitle" vars={{ name: dish.name }} />
        </h2>
        <p>{dish.what}</p>
      </section>
      <section>
        <h2>
          <T
            k="x.pages.akalatOne.ingredientsTitle"
            vars={{ name: dish.name }}
          />
        </h2>
        <p>{dish.ingredients}</p>
      </section>
      <section>
        <h2>
          <T k="p.akalatOne.t3" />
        </h2>
        <p>{dish.served}</p>
      </section>
      <section aria-labelledby="dish-products">
        <h2 id="dish-products">
          <T k="x.pages.akalatOne.productsTitle" vars={{ name: dish.name }} />
        </h2>
        {products.length ? (
          <>
            <p>
              <T k="p.akalatOne.t4" />
            </p>
            <div className="product-grid">
              {products.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  labels={productStatusLabels(texts)}
                />
              ))}
            </div>
            <Link
              className="button"
              href={`/browse?q=${encodeURIComponent(dish.search)}`}
            >
              <T k="x.pages.akalatOne.allResults" vars={{ name: dish.name }} />
            </Link>
          </>
        ) : (
          <>
            <p>
              <T k="x.pages.akalatOne.noProducts" vars={{ name: dish.name }} />
            </p>
            <div className="dish-actions">
              <Link className="button" href="/producers">
                <T k="p.akalatOne.t5" />
              </Link>
              <Link className="button secondary" href="/register">
                <T k="p.akalatOne.t6" />
              </Link>
            </div>
          </>
        )}
      </section>
      <nav
        className="dish-more"
        aria-label={txb("x.pages.akalatOne.othersAria")}
      >
        <h2>
          <T k="p.akalatOne.t7" />
        </h2>
        <p>
          {others.map((d) => (
            <Link key={d.slug} href={dishPath(d)} prefetch={false}>
              {d.name}
            </Link>
          ))}
        </p>
      </nav>
    </article>
  );
}
