import Link from "next/link";
import { T } from "@/components/site-texts";
import { getSiteTexts } from "@/server/settings";
import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.support"),
    description: "كيف تتواصل مع أكلات جدتنا، وتبلغ عن محتوى، وتحذف حسابك.",
    alternates: { canonical: "/support" },
  };
}

/** صفحة الدعم: رابط الدعم المطلوب في متجري آبل وقوقل. */
export default async function SupportPage() {
  const t = await getSiteTexts();
  return (
    <article className="wrap prose page-space">
      <h1>
        <T k="x.pages.support.title" />
      </h1>
      {t["support.contact"] ? (
        <p>
          <strong>
            <T k="x.pages.support.contactLabel" />
          </strong>{" "}
          <bdi>{t["support.contact"]}</bdi>
        </p>
      ) : null}
      {t["support.hours"] && <p>{t["support.hours"]}</p>}
      <p>
        <Link className="button" href="/support/messages">
          {t["support.title"] || "رسائلي للإدارة"}
        </Link>
      </p>
      <h2>
        <T k="x.pages.support.orderTitle" />
      </h2>
      <p>
        <T k="x.pages.support.orderText" />{" "}
        <Link href="/orders">
          <T k="x.pages.support.ordersLink" />
        </Link>
        .
      </p>
      <h2>
        <T k="x.pages.support.reportTitle" />
      </h2>
      <ul>
        <li>
          <T k="x.pages.support.reportFromPage" />
        </li>
        <li>
          <T k="x.pages.support.reportFromChat" />
        </li>
      </ul>
      <h2>
        <T k="x.pages.support.accountTitle" />
      </h2>
      <p>
        <T k="x.pages.support.accountText" />{" "}
        <Link href="/account/delete">
          <T k="x.pages.support.deleteLink" />
        </Link>
        <T k="x.pages.support.accountSee" />{" "}
        <Link href="/privacy">
          <T k="x.pages.support.privacyLink" />
        </Link>{" "}
        <T k="x.pages.support.and" />
        <Link href="/terms">
          <T k="x.pages.support.termsLink" />
        </Link>
        .
      </p>
    </article>
  );
}
