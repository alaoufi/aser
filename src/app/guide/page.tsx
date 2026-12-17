import { T } from "@/components/site-texts";
import type { Metadata } from "next";
import { GuideBook } from "@/components/public/guide-book";
import { openGraph } from "@/lib/seo";
import { SITE_VERSION } from "@/lib/version";
import { pageTitle } from "@/app/page-title";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.guide"),
    description:
      "دليل أكلات جدتنا خطوة بخطوة: الحساب، والطلب، والمحادثات والرسائل الصوتية، والحظر، والاشتراكات، ولوحة الأسرة المنتجة، والمندوبين.",
    alternates: { canonical: "/guide" },
    openGraph: openGraph({
      title: "دليل المستخدم — أكلات جدتنا",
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
        <p>
          <T k="x.pages.guide.intro" />
        </p>
      </div>
      <GuideBook version={SITE_VERSION} />
    </div>
  );
}
