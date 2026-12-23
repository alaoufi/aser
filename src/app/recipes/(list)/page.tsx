import type { Metadata } from "next";
import { PageShare } from "@/components/public/page-share";
import Link from "next/link";
import { getSiteTexts } from "@/server/settings";
import { publicRecipes, RECIPE_SORTS, recipeSort } from "@/server/recipes";
import { RecipeSortSelect } from "@/components/public/recipe-sort";
import { LiveSearchForm } from "@/components/public/live-search-form";
import { recipeCategoryFilter } from "@/server/recipe-categories";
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
  searchParams: Promise<{
    q?: string | string[];
    sort?: string | string[];
    cat?: string | string[];
  }>;
}) {
  const sp = await searchParams;
  const first = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
  const q = first(sp.q)?.trim().slice(0, 80) ?? "";
  const sort = recipeSort(first(sp.sort));
  const categories = await recipeCategoryFilter();
  // تصنيف غير موجود في القائمة يُهمل (يعرض الكل) بدل نتيجة فارغة مضللة.
  const picked = categories.find((c) => c.id === first(sp.cat));
  const [texts, recipes] = await Promise.all([
    getSiteTexts(),
    publicRecipes(q, sort, picked?.id ?? ""),
  ]);
  const sortLabel = (k: string) =>
    texts[`recipes.sort.${k}` as keyof typeof texts] || k;
  return (
    <article className="wrap page-space recipes-page">
      <h1>{texts["recipes.title"] || "مكتبة أكلات جدتنا"}</h1>
      <PageShare page="recipes" />
      {texts["recipes.intro"] && <p>{texts["recipes.intro"]}</p>}
      <RecipesMine />
      <LiveSearchForm
        action="/recipes"
        className="recipes-search"
        role="search"
      >
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={80}
          autoComplete="off"
          aria-label={texts["recipes.search"] || "ابحث في الطبخات"}
          placeholder={texts["recipes.search"] || "ابحث في الطبخات"}
        />
        <RecipeSortSelect
          label={texts["recipes.sort"] || "الترتيب"}
          value={sort}
          options={Object.keys(RECIPE_SORTS).map((k) => ({
            value: k,
            label: sortLabel(k),
          }))}
        />
        {categories.length > 0 && (
          <RecipeSortSelect
            name="cat"
            label={texts["recipes.filter.category"] || "التصنيف"}
            value={picked?.id ?? ""}
            options={[
              {
                value: "",
                label: texts["recipes.filter.all"] || "كل التصنيفات",
              },
              ...categories.map((c) => ({
                value: c.id,
                label: `${c.label} (${c.n})`,
              })),
            ]}
          />
        )}
      </LiveSearchForm>
      {/* كل الطبخات المنشورة لكل الأعضاء، قائمة مرتبة (طلب المالك 2026-12-20). */}
      <h2 className="recipes-all-title">
        {(picked
          ? (texts["recipes.inCategory"] || "طبخات «{cat}» ({n})").replace(
              "{cat}",
              picked.label,
            )
          : texts["recipes.all"] || "كل الطبخات ({n})"
        ).replace("{n}", String(recipes.length))}
      </h2>
      {recipes.length === 0 ? (
        <p className="muted">
          {q || picked
            ? texts["recipes.noResults"] || "لا توجد طبخة بهذا البحث."
            : texts["recipes.empty"] || "لا توجد طبخات منشورة بعد."}
        </p>
      ) : (
        <ol className="recipes-list">
          {/* قائمة بلا صور: الطبخة والاسم والتصنيف فقط (طلب المالك 2026-12-20). */}
          {recipes.map((r) => (
            <li key={r.id}>
              <Link href={`/recipes/${r.id}`} className="recipe-row">
                <strong>{r.title}</strong>
                <small>
                  {(texts["recipes.by"] || "بقلم: {name}").replace(
                    "{name}",
                    r.byline,
                  )}
                </small>
                <span className="recipe-row-category">
                  {r.category || texts["recipes.noCategory"] || "بلا تصنيف"}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
