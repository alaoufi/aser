import type { Metadata } from "next";
import Link from "next/link";
import { getSiteTexts } from "@/server/settings";
import { RecipeForm } from "@/components/public/recipes";
import { pageTitle } from "@/app/page-title";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.recipeNew"),
    robots: { index: false, follow: true },
  };
}

/** إضافة طبخة لأي عضو مسجّل؛ تُراجع قبل نشرها (طلب المالك 2026-12-16). */
export default async function NewRecipePage() {
  const texts = await getSiteTexts();
  return (
    <article className="wrap page-space recipes-page">
      <p>
        <Link href="/recipes">{texts["recipes.back"] || "← كل الطبخات"}</Link>
      </p>
      <h1>{texts["recipes.form.title"] || "أضف طبختك"}</h1>
      <RecipeForm />
    </article>
  );
}
