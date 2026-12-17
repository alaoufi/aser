import type { Metadata } from "next";
import { getSiteTexts } from "@/server/settings";
import { SuggestionForm } from "@/components/public/suggestion-form";
import { pageTitle } from "@/app/page-title";
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.suggestions"),
    description: "أرسل اقتراحك لتحسين أكلات جدتنا، ويصل لإدارة الموقع مباشرة.",
    alternates: { canonical: "/suggestions" },
  };
}
export const dynamic = "force-dynamic";
/** الاقتراحات: متاحة للجميع، وتصل لمسؤول الإدارة وحده. */
export default async function SuggestionsPage() {
  const texts = await getSiteTexts();
  return (
    <article className="wrap prose page-space">
      <h1>{texts["suggest.title"] || "اقتراحاتكم"}</h1>
      {texts["suggest.intro"] && <p>{texts["suggest.intro"]}</p>}
      <SuggestionForm />
    </article>
  );
}
