import type { Metadata } from "next";
import { T } from "@/components/site-texts";
import { APP_STORE_URL, PLAY_STORE_URL } from "@/server/settings";
import { pageTitle } from "@/app/page-title";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.updateApp"),
    robots: { index: false, follow: false },
  };
}

/**
 * إجبار تحديث التطبيق القديم (طلب المالك 2026-11-25: «إذا فيه تحديث يحوّل للتحديث ولا يقبل يواصل»).
 * النسخ القديمة تفتح jdatna.com/?source=app (أندرويد) و?source=ios (الآيفون)، والجديدة تفتح jdtna.sa،
 * فيحوّل src/proxy.ts فتح التطبيق القديم إلى هنا. لا رابط للمواصلة في الموقع: الزر الوحيد للمتجر.
 */
export default async function UpdateApp({
  searchParams,
}: {
  searchParams: Promise<{ p?: string }>;
}) {
  const ios = (await searchParams).p === "ios";
  return (
    <article className="wrap prose page-space update-app">
      <h1>
        <T k="x.pages.updateApp.title" />
      </h1>
      <p className="lead">
        <T k="x.pages.updateApp.lead" />
      </p>
      <div className="dish-actions">
        <a className="button" href={ios ? APP_STORE_URL : PLAY_STORE_URL}>
          {ios ? (
            <T k="x.pages.updateApp.iosButton" />
          ) : (
            <T k="x.pages.updateApp.androidButton" />
          )}
        </a>
      </div>
    </article>
  );
}
