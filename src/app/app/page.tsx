import type { Metadata } from "next";
import { headers } from "next/headers";
import { T } from "@/components/site-texts";
import { InviteLanding } from "@/components/public/invite-landing";
import { platformOf } from "@/lib/platform";
import { APP_STORE_URL, PLAY_STORE_URL, getAppLinks } from "@/server/settings";
import { pageTitle } from "@/app/page-title";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.app"),
    description:
      "حمّل تطبيق أكلات جدتنا على الآيفون من App Store أو على أندرويد من Google Play.",
    alternates: { canonical: "/app" },
  };
}

/**
 * رابط مختصر واحد للتطبيق: jdtna.sa/app. على الجوال الصفحة القصيرة نفسها لدعوة الصديق ثم متجره
 * (قرار المالك 2026-11-27)، وفي الكمبيوتر صفحة فيها الرابطان. ورابط العضو jdtna.sa/app/رقمه يُحسب له.
 */
export default async function AppLink() {
  const agent = (await headers()).get("user-agent") ?? "";
  const platform = platformOf(agent);
  if (platform !== "web") {
    const links = await getAppLinks();
    const store =
      platform === "ios" && links.showAppStore
        ? APP_STORE_URL
        : platform === "android" && links.showPlayStore
          ? PLAY_STORE_URL
          : null;
    return <InviteLanding platform={platform} store={store} />;
  }
  return (
    <article className="wrap prose page-space app-links">
      <h1>
        <T k="x.pages.app.title" />
      </h1>
      <p className="lead">
        <T k="x.pages.app.lead" />
      </p>
      <div className="dish-actions">
        <a className="button" href={APP_STORE_URL}>
          <T k="x.pages.app.iosButton" />
        </a>
        <a className="button secondary" href={PLAY_STORE_URL}>
          <T k="x.pages.app.androidButton" />
        </a>
      </div>
      <p>
        <T k="x.pages.app.shortIntro" /> <bdi dir="ltr">jdtna.sa/app</bdi>{" "}
        <T k="x.pages.app.shortAll" />
        <bdi dir="ltr">jdtna.sa/ios</bdi> <T k="x.pages.app.shortIos" />
        <bdi dir="ltr">jdtna.sa/gl</bdi> <T k="x.pages.app.shortAndroid" />
      </p>
    </article>
  );
}
