import type { Metadata } from "next";
import { PageShare } from "@/components/public/page-share";
import Link from "next/link";
import { StarDefs, Stars } from "@/components/public/stars";
import { getSiteTexts } from "@/server/settings";
import { publicRecipes } from "@/server/recipes";
import { RecipesMine } from "@/components/public/recipes";
import { pageTitle } from "@/app/page-title";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.recipes"),
    description: await pageTitle("seo.recipes.description"),
    alternates: { canonical: "/recipes" },
  };
}
export const dynamic = "force-dynamic";

/** «مكتبة الطبخات» (طلب المالك 2026-12-16): المعتمدة للجميع، مع بحث بالاسم أو المكوّن. */
export default async function RecipesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 80) ?? "";
  const [texts, recipes] = await Promise.all([
    getSiteTexts(),
    publicRecipes(q),
  ]);
  return (
    <article className="wrap page-space recipes-page">
      <h1>{texts["recipes.title"] || "مكتبة أكلات جدتنا"}</h1>
      <StarDefs />
      <PageShare page="recipes" />
      {texts["recipes.intro"] && <p>{texts["recipes.intro"]}</p>}
      <RecipesMine />
      <form action="/recipes" className="recipes-search" role="search">
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={80}
          aria-label={texts["recipes.search"] || "ابحث في الطبخات"}
          placeholder={texts["recipes.search"] || "ابحث في الطبخات"}
        />
        <button type="submit" className="button secondary">
          {texts["recipes.searchButton"] || "ابحث"}
        </button>
      </form>
      {recipes.length === 0 ? (
        <p className="muted">
          {q
            ? texts["recipes.noResults"] || "لا توجد طبخة بهذا البحث."
            : texts["recipes.empty"] || "لا توجد طبخات منشورة بعد."}
        </p>
      ) : (
        <ul className="recipes-grid">
          {recipes.map((r) => (
            <li key={r.id}>
              <Link href={`/recipes/${r.id}`} className="recipe-card">
                {r.images[0] ? (
                  <img src={r.images[0]} alt="" loading="lazy" />
                ) : (
                  <span className="recipe-card-mark" aria-hidden="true">
                    ♧
                  </span>
                )}
                <strong>{r.title}</strong>
                <small>
                  {(texts["recipes.by"] || "بقلم: {name}").replace(
                    "{name}",
                    r.byline,
                  )}
                </small>
                {r.ratingCount > 0 && (
                  <Stars value={r.rating} count={r.ratingCount} size={14} />
                )}
                {/* المشاهدات في البطاقة (طلب المالك 2026-12-20). */}
                <span className="recipe-card-views">
                  {(texts["recipes.card.views"] || "👁 {n} مشاهدة").replace(
                    "{n}",
                    String(r.views),
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
