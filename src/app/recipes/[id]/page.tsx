import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getSiteTexts } from "@/server/settings";
import { sessionUser } from "@/server/auth";
import { getRecipe } from "@/server/recipes";
import { can } from "@/lib/permissions";
import {
  RecipeDelete,
  RecipeEditLink,
  RecipeShare,
  RecipeShareTop,
} from "@/components/public/recipes";
import { RecipeRating } from "@/components/public/recipe-rating";

export const dynamic = "force-dynamic";

async function viewer() {
  return sessionUser(
    new Request("http://local/", { headers: new Headers(await headers()) }),
  ).catch(() => null);
}
async function load(id: string) {
  return getRecipe(id, await viewer());
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const r = await load((await params).id);
  if (!r) return { title: await pageTitle("x.misc.title.recipes") };
  return {
    title: await pageTitle("x.misc.title.recipe", { title: r.title }),
    description: r.ingredients.slice(0, 150),
    alternates: { canonical: `/recipes/${r.id}` },
    robots:
      r.status === "approved" ? undefined : { index: false, follow: false },
  };
}

/** صفحة الطبخة: المكونات والمقادير والطريقة، والفوائد والملاحظات إن كُتبت. */
export default async function RecipePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sent?: string }>;
}) {
  const [user, texts, sp] = await Promise.all([
    viewer(),
    getSiteTexts(),
    searchParams,
  ]);
  const r = await getRecipe((await params).id, user);
  if (!r) notFound();
  const t = (k: keyof typeof texts, fallback: string) => texts[k] || fallback;
  const section = (title: string, body: string) =>
    body ? (
      <section className="recipe-section">
        <h2>{title}</h2>
        <p>{body}</p>
      </section>
    ) : null;
  return (
    <article className="wrap page-space recipe-page">
      <p className="no-print">
        <Link href="/recipes">{t("recipes.back", "← كل الطبخات")}</Link>
      </p>
      {sp.sent && r.mine && (
        <p role="status" className="recipe-notice">
          {t("recipes.form.sent", "وصلت طبختك ✓")}
        </p>
      )}
      {r.status === "pending" && !(sp.sent && r.mine) && (
        <p className="recipe-notice">{t("recipes.pending", "")}</p>
      )}
      {r.status === "rejected" && (
        <p className="recipe-notice recipe-rejected">
          {t("recipes.rejected", "لم تُنشر الطبخة: {note}").replace(
            "{note}",
            r.reviewNote,
          )}
        </p>
      )}
      <h1>{r.title}</h1>
      <p className="muted">
        {t("recipes.by", "بقلم: {name}").replace("{name}", r.byline)}
        {r.category && (
          <>
            {" · "}
            {t("recipes.category", "التصنيف: {name}").replace(
              "{name}",
              r.category,
            )}
          </>
        )}
      </p>
      {r.status === "approved" && (
        <RecipeShareTop
          recipe={{
            id: r.id,
            title: r.title,
            byline: r.byline,
            ingredients: r.ingredients,
            method: r.method,
            benefits: r.benefits,
            notes: r.notes,
            image: r.images[0] ?? null,
          }}
          likes={r.likes}
          liked={Boolean(r.liked)}
          pdfDownloads={r.pdfDownloads}
          shares={r.shares}
          views={r.views}
          signedIn={Boolean(user)}
          mine={Boolean(r.mine)}
          showLikers={Boolean(r.mine || (user && can(user, "recipes")))}
        />
      )}
      {r.status === "approved" && (
        <RecipeRating
          id={r.id}
          rating={r.rating}
          ratingCount={r.ratingCount}
          myStars={r.myStars ?? null}
          signedIn={Boolean(user)}
          mine={Boolean(r.mine)}
        />
      )}
      {r.images.length > 0 && (
        <div className="recipe-images">
          {r.images.map((src, i) => (
            <img key={src} src={src} alt={`${r.title} ${i + 1}`} />
          ))}
        </div>
      )}
      {section(t("recipes.ingredients", "المكونات والمقادير"), r.ingredients)}
      {section(t("recipes.method", "الطريقة"), r.method)}
      {section(t("recipes.benefits", "فوائدها"), r.benefits)}
      {section(t("recipes.notes", "ملاحظات"), r.notes)}
      {r.status === "approved" && <RecipeShare title={r.title} />}
      {r.mine && <RecipeEditLink id={r.id} />}
      {r.mine && <RecipeDelete id={r.id} title={r.title} />}
      <p className="print-only recipe-print-source">
        {t("recipes.printSource", "من مكتبة أكلات جدتنا: {url}").replace(
          "{url}",
          `jdtna.sa/recipes/${r.id}`,
        )}
      </p>
    </article>
  );
}
