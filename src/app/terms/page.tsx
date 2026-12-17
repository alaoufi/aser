import type { Metadata } from "next";
import { T } from "@/components/site-texts";
import { pageTitle } from "@/app/page-title";
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.terms"),
    description:
      "شروط استخدام منصة أكلات جدتنا: التزامات العملاء والأسر المنتجة والمندوبين، وحدود مسؤولية المنصة.",
    alternates: { canonical: "/terms" },
  };
}
export default function Terms() {
  return (
    <article className="wrap prose page-space">
      <p className="eyebrow">
        <T k="x.pages.terms.eyebrow" />
      </p>
      <h1>
        <T k="x.pages.terms.title" />
      </h1>
      <h2>
        <T k="x.pages.terms.s1Title" />
      </h2>
      <p>
        <T k="x.pages.terms.s1P1" />
      </p>
      <h2>
        <T k="x.pages.terms.s2Title" />
      </h2>
      <p>
        <T k="x.pages.terms.s2P1" />
      </p>
      <h2>
        <T k="x.pages.terms.s3Title" />
      </h2>
      <p>
        <T k="x.pages.terms.s3P1" />
      </p>
      <h2>
        <T k="x.pages.terms.s4Title" />
      </h2>
      <p>
        <T k="x.pages.terms.s4P1" />
      </p>
      <h2>
        <T k="x.pages.terms.s5Title" />
      </h2>
      <p>
        <T k="x.pages.terms.s5P1" />
      </p>
      <h2>
        <T k="x.pages.terms.s6Title" />
      </h2>
      <p>
        <T k="x.pages.terms.s6P1" />
      </p>
      <h2>
        <T k="x.pages.terms.s7Title" />
      </h2>
      <p>
        <T k="x.pages.terms.s7P1" />
      </p>
    </article>
  );
}
