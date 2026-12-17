import type { Metadata } from "next";
import { T } from "@/components/site-texts";
import { pageTitle } from "@/app/page-title";
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.privacy"),
    description:
      "سياسة الخصوصية في أكلات جدتنا: البيانات التي نجمعها، وكيف نستخدمها ونحميها، وحقوقك فيها.",
    alternates: { canonical: "/privacy" },
  };
}
export default function Privacy() {
  return (
    <article className="wrap prose page-space">
      <p className="eyebrow">
        <T k="x.pages.privacy.eyebrow" />
      </p>
      <h1>
        <T k="x.pages.privacy.title" />
      </h1>
      <p className="lead">
        <T k="x.pages.privacy.lead" />
      </p>
      <h2>
        <T k="x.pages.privacy.s1Title" />
      </h2>
      <p>
        <T k="x.pages.privacy.s1P1" />
      </p>
      <h2>
        <T k="x.pages.privacy.s2Title" />
      </h2>
      <p>
        <T k="x.pages.privacy.s2P1" />
      </p>
      <p>
        <T k="x.pages.privacy.s2P2" />
      </p>
      <p>
        <T k="x.pages.privacy.s2P3" />
      </p>
      <h2>
        <T k="x.pages.privacy.s3Title" />
      </h2>
      <p>
        <T k="x.pages.privacy.s3P1" />
      </p>
      <h2>
        <T k="x.pages.privacy.s4Title" />
      </h2>
      <p>
        <T k="x.pages.privacy.s4P1" />
      </p>
      <p>
        <T k="x.pages.privacy.s4P2a" />{" "}
        <a href="/account/delete">
          <T k="x.pages.privacy.s4P2deleteLink" />
        </a>{" "}
        <T k="x.pages.privacy.s4P2b" />{" "}
        <a href="/support">
          <T k="x.pages.privacy.s4P2supportLink" />
        </a>
        .
      </p>
      <h2>
        <T k="x.pages.privacy.s5Title" />
      </h2>
      <ul>
        <li>
          <strong>
            <T k="x.pages.privacy.s5LocationLabel" />
          </strong>{" "}
          <T k="x.pages.privacy.s5LocationText" />
        </li>
        <li>
          <strong>
            <T k="x.pages.privacy.s5PushLabel" />
          </strong>{" "}
          <T k="x.pages.privacy.s5PushText" />
        </li>
        <li>
          <strong>
            <T k="x.pages.privacy.s5SuggestLabel" />
          </strong>{" "}
          <T k="x.pages.privacy.s5SuggestText" />
        </li>
        <li>
          <strong>
            <T k="x.pages.privacy.s5ChatLabel" />
          </strong>{" "}
          <T k="x.pages.privacy.s5ChatText" />
        </li>
      </ul>
      <h2>
        <T k="x.pages.privacy.s6Title" />
      </h2>
      <p>
        <T k="x.pages.privacy.s6P1" />
      </p>
    </article>
  );
}
