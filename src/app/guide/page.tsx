import { T } from "@/components/site-texts";
import { PageShare } from "@/components/public/page-share";
import type { Metadata } from "next";
import { GuideBook } from "@/components/public/guide-book";
import { openGraph } from "@/lib/seo";
import { SITE_VERSION } from "@/lib/version";
import { pageTitle } from "@/app/page-title";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.guide"),
    description: await pageTitle("seo.guide.description"),
    alternates: { canonical: "/guide" },
    openGraph: openGraph({
      title: await pageTitle("seo.guide.shareTitle"),
      url: "/guide",
    }),
  };
}

/** دليل المستخدم: كتاب ثلاثي الأبعاد بفهرس في أوله، ونص متصل للطباعة. */
export default function Guide() {
  return (
    <div className="wrap page-space">
      <div className="page-intro">
        <p className="eyebrow">
          <T k="x.pages.guide.eyebrow" />
        </p>
        <h1>
          <T k="x.pages.guide.title" />
        </h1>
        <PageShare page="guide" />
        <p>
          <T k="x.pages.guide.intro" />
        </p>
      </div>
      <GuideBook version={SITE_VERSION} />
    </div>
  );
}
