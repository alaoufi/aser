import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getSiteTexts } from "@/server/settings";
import { sessionUser } from "@/server/auth";
import { getRecipe } from "@/server/recipes";
import { RecipeForm } from "@/components/public/recipes";
import { pageTitle } from "@/app/page-title";
import { recipeCategoryOptions } from "@/server/recipe-categories";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.recipeEdit"),
    robots: { index: false, follow: false },
  };
}

/** تعديل الطبخة لكاتبها فقط (طلب المالك 2026-12-20)؛ غيره يرى «غير موجودة». */
export default async function EditRecipePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await sessionUser(
    new Request("http://local/", { headers: new Headers(await headers()) }),
  ).catch(() => null);
  const [texts, r, categories] = await Promise.all([
    getSiteTexts(),
    getRecipe((await params).id, user),
    recipeCategoryOptions(),
  ]);
  if (!r?.mine) notFound();
  return (
    <article className="wrap page-space recipes-page">
      <p>
        <Link href={`/recipes/${r.id}`}>
          {texts["recipes.edit.back"] || "← العودة للطبخة"}
        </Link>
      </p>
      <h1>{texts["recipes.edit.title"] || "تعديل الطبخة"}</h1>
      {r.status === "approved" && (
        <p className="recipe-notice">
          {texts["recipes.edit.reviewNote"] ||
            "طبختك منشورة، وتبقى منشورة بعد التعديل، وتصل الإدارة رسالة بالتعديل."}
        </p>
      )}
      <RecipeForm
        categories={categories}
        initial={{
          id: r.id,
          title: r.title,
          ingredients: r.ingredients,
          method: r.method,
          benefits: r.benefits,
          notes: r.notes,
          authorName: r.authorName,
          useRealName: r.useRealName,
          allowShare: r.allowShare,
          approved: r.status === "approved",
          imagesCount: r.images.length,
          categoryId: r.categoryId,
        }}
      />
    </article>
  );
}
