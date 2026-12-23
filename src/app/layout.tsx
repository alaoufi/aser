import { LocationPrompt } from "@/components/maps/my-location";
import { MobileNavigation } from "@/components/public/mobile-navigation";
import { CountryBackdrop } from "@/components/public/country-mark";
import { NotificationsBell } from "@/components/public/notifications-bell";
import { PushChime } from "@/components/public/push-chime";
import { activityTotals } from "@/server/activity";
import { publicVisitSnapshot } from "@/server/views";
import { HeaderShare } from "@/components/public/header-share";
import { BottomNav } from "@/components/public/bottom-nav";
import { AboutTicker } from "@/components/public/about-ticker";
import { AccountLink } from "@/components/public/account-link";
import { OrderAlert } from "@/components/public/order-alert";
import { AdminMessageAlert } from "@/components/public/admin-message-alert";
import { InstallPrompt } from "@/components/public/install-prompt";
import { SiteOnly } from "@/components/public/site-only";
import { PushSetup } from "@/components/public/push-setup";
import { InviteClipboard } from "@/components/public/invite-clipboard";
import { SaveToast } from "@/components/public/save-toast";
import { ConfirmHost } from "@/components/public/confirm-host";
import { PopupDismiss } from "@/components/public/popup-dismiss";
import { MessageAlert, MessagesLink } from "@/components/public/message-alert";
import { FamilyWelcome } from "@/components/public/family-welcome";
import { settingValues } from "@/server/admin-settings";
import { OrderReceipt } from "@/components/public/order-receipt";
import { StarDefs } from "@/components/public/stars";
import { LatinDigits } from "@/components/public/latin-digits";
import { SITE_VERSION } from "@/lib/version";
import { FamilyStatusChip } from "@/components/forms/family-status";
import "./fonts.css";
import type { Metadata, Viewport } from "next";
import { preload } from "react-dom";
import Link from "next/link";
import { cookies } from "next/headers";
import Image from "next/image";
import "./globals.css";
import "./heritage.css";
import "./najdi.css";
import "./palettes.css";
import "./family-table.css";
import "./type-scale.css";
import "./motion.css";
import {
  APP_STORE_ID,
  APP_STORE_URL,
  PLAY_STORE_URL,
  getAppLinks,
  getDomainVerifications,
  getSiteTexts,
  visitorTemplate,
} from "@/server/settings";
import { StoreBadges } from "@/components/public/store-badges";
import { NavProgress } from "@/components/public/nav-progress";
import { VerifiedStore } from "@/components/public/verified-store";
import { VerifiedStoreGate } from "@/components/public/verified-store-gate";
import { dishPath, findDish } from "@/lib/dishes";
import { TemplateSwitcher } from "@/components/public/template-switcher";
import { SiteTextsProvider, T } from "@/components/site-texts";
import { siteTextDefaults } from "@/lib/site-texts";
import { textOf } from "@/app/text-of";
import {
  AppearancePicker,
  PALETTE_SCRIPT,
} from "@/components/public/appearance-picker";
import { VisitStats } from "@/components/public/visit-stats";
import { ManagersOnly } from "@/components/public/managers-only";
import { VisitTracker } from "@/components/public/visit-tracker";
import { JsonLd } from "@/components/public/json-ld";
import {
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_URL,
} from "@/lib/seo";
// القالب يُقرأ عند كل طلب حتى يسري اختيار الإدارة فورًا على كل الصفحات.
export const dynamic = "force-dynamic";
/** مستمع فارغ سلبي يكفي ليطبّق Safari على iOS حالة :active عند اللمس. */
const TOUCH_ACTIVE_SCRIPT = `document.addEventListener("touchstart",function(){},{passive:true})`;
const siteMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "أكلات جدتنا | من بيوت أهلنا",
    template: "%s | أكلات جدتنا",
  },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: SITE_NAME,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "ar_SA",
    siteName: SITE_NAME,
    title: "أكلات جدتنا | أكلات شعبية وطبخ بيت من الأسر المنتجة",
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/brand/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "أكلات جدتنا — أكل شعبي سعودي من بيوت الأسر المنتجة",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "أكلات جدتنا | أكلات شعبية وطبخ بيت من الأسر المنتجة",
    description: SITE_DESCRIPTION,
    images: ["/brand/og-image.jpg"],
  },
  // رموز التحقق لـ Google Search Console وBing Webmaster من متغيرات الخادم (لا أسرار فيها).
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    // رمز Bing Webmaster لحساب المالك (عام بطبيعته، ويصلح لكل مواقع الحساب؛ متغير الخادم يغيّره إن لزم).
    other: {
      "msvalidate.01":
        process.env.BING_SITE_VERIFICATION ||
        "DD56AF86857C1DF8A258AB365A6A4C76",
    },
  },
  category: "food",
  icons: {
    icon: {
      url: "/brand/jdatna-icon.png",
      type: "image/png",
      sizes: "64x64",
    },
    apple: { url: "/brand/jdatna-apple-icon.png", sizes: "180x180" },
  },
  appleWebApp: {
    capable: true,
    title: "أكلات جدتنا",
    statusBarStyle: "default",
  },
};
/**
 * رمز إثبات ملكية النطاق (المركز السعودي للأعمال) من «الإدارة ← إثبات ملكية النطاق»:
 * <meta name="domain-verification" content="…"> في <head> كل صفحة، ومنها الرئيسية.
 */
export async function generateMetadata(): Promise<Metadata> {
  const [codes, texts, appLinks] = await Promise.all([
    getDomainVerifications(),
    getSiteTexts().catch(() => null),
    getAppLinks().catch(() => null),
  ]);
  // عنوان التبويب الافتراضي وقالبه من «نصوص الموقع»؛ القالب بلا %s يعود للأصلي حتى لا تتطابق العناوين.
  const template = texts?.["x.misc.title.template"];
  const title = {
    default:
      texts?.["x.misc.title.siteDefault"] ||
      siteTextDefaults["x.misc.title.siteDefault"],
    template: template?.includes("%s")
      ? template
      : siteTextDefaults["x.misc.title.template"],
  };
  // الوصف وعنوان المشاركة ووصف صورتها من «نصوص الموقع» (طلب المالك 2026-12-18).
  const t = textOf(texts ?? {});
  const description = t("seo.site.description");
  const shareTitle = t("seo.home.shareTitle");
  const shared = {
    ...siteMetadata,
    title,
    description,
    openGraph: {
      ...siteMetadata.openGraph,
      title: shareTitle,
      description,
      images: [
        {
          url: "/brand/og-image.jpg",
          width: 1200,
          height: 630,
          alt: t("seo.site.imageAlt"),
        },
      ],
    },
    twitter: { ...siteMetadata.twitter, title: shareTitle, description },
    // شريط تطبيق الآيفون في Safari (Smart App Banner) حين يُظهر المالك زر App Store (2026-12-18).
    ...(appLinks?.showAppStore ? { itunes: { appId: APP_STORE_ID } } : {}),
  };
  if (!codes.length) return shared;
  return {
    ...shared,
    verification: {
      ...siteMetadata.verification,
      other: {
        ...siteMetadata.verification?.other,
        "domain-verification": codes,
      },
    },
  };
}
// viewportFit=cover: داخل تطبيق الآيفون تمتد الصفحة تحت شريط الساعة، فنحجز له مسافته (safe-area) في CSS.
export const viewport: Viewport = {
  themeColor: "#2e1d12",
  viewportFit: "cover",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // الخط العربي الأساسي يُطلب مع أول الصفحة، لا بعد قراءة ملف التنسيق، فيظهر النص بخطه أسرع.
  preload("/fonts/noto-sans-arabic-core.woff2", {
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });
  // زائر بلا جلسة: القائمة السفلية تُرسم في HTML الخادم فورًا بدل انتظار /api/session.
  const guest = !(await cookies()).has("jdatna_session");
  const [template, texts, appLinks, domainCodes, activity, visits, settings] =
    await Promise.all([
      visitorTemplate(),
      getSiteTexts(),
      getAppLinks(),
      getDomainVerifications(),
      activityTotals(),
      publicVisitSnapshot(),
      settingValues(),
    ]);
  const txb = textOf(texts);
  // للمتصفح النصوص التي عدّلتها الإدارة أو أخفتها فقط (طلب المالك 2026-12-18: السرعة). الأصلية موجودة
  // في ملفات الموقع المحفوظة في الجهاز؛ كانت كل صفحة تحمل 3252 نصًا (260KB) مكررة في HTML.
  const changedTexts = Object.fromEntries(
    (Object.keys(texts) as (keyof typeof texts)[])
      .filter((k) => texts[k] !== siteTextDefaults[k])
      .map((k) => [k, texts[k]]),
  ) as Partial<typeof texts>;
  // نصوص «ألوان الموقع» لمنتقي الرأس وقائمة الجوال معًا.
  const paletteTexts = {
    button: texts["palette.button"] || "ألوان الموقع",
    title: texts["palette.title"] || "ألوان الموقع",
    note: texts["palette.note"],
    sadu: texts["palette.sadu"] || "السدو",
    nakheel: texts["palette.nakheel"] || "النخيل",
    teen: texts["palette.teen"] || "الطين",
    qahwa: texts["palette.qahwa"] || "القهوة والهيل",
    zafaran: texts["palette.zafaran"] || "الزعفران",
    neel: texts["palette.neel"] || "النيلة",
  };
  return (
    <html
      lang="ar"
      dir="rtl"
      data-scroll-behavior="smooth"
      data-template={template}
      // data-palette يضعه سكربت «ألوان الموقع» قبل التحميل من اختيار الزائر في جهازه.
      suppressHydrationWarning
    >
      {/*
        وسم إثبات الملكية حرفيًا كما تكتبه منصة المركز السعودي للأعمال، بلا «/» في آخره
        (Next.js يكتب وسوم metadata بـ «/>»، وقد يطابق فاحص المنصة النص حرفيًا).
        داخل noscript: الفاحصات التي لا تشغّل JavaScript تقرؤه وسمًا في <head>، والمتصفح يتجاهله.
        الرمز حروف وأرقام فقط (parseDomainVerification)، فلا يُحقن به شيء.
      */}
      {domainCodes.length > 0 && (
        <head>
          <noscript
            // biome-ignore lint/security/noDangerouslySetInnerHtml: الرموز مقيّدة بحروف وأرقام (getDomainVerifications)، والوسم يجب أن يُكتب حرفيًا
            dangerouslySetInnerHTML={{
              __html: domainCodes
                .map((c) => `<meta name="domain-verification" content="${c}">`)
                .join(""),
            }}
          />
        </head>
      )}
      <body>
        {/* لون الزائر قبل رسم الصفحة (نص ثابت من الكود، لا مدخلات). */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: نص ثابت من الكود يقرأ اختيار الزائر من جهازه
          dangerouslySetInnerHTML={{ __html: PALETTE_SCRIPT }}
        />
        {/* Safari على الآيفون لا يطبّق :active («الختم الذهبي») إلا إن وُجد مستمع touchstart. */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: نص ثابت من الكود بلا مدخلات
          dangerouslySetInnerHTML={{ __html: TOUCH_ACTIVE_SCRIPT }}
        />
        <SiteTextsProvider texts={changedTexts}>
          <StarDefs />
          <LatinDigits />
          <JsonLd
            data={{
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Organization",
                  "@id": SITE_URL + "/#organization",
                  name: SITE_NAME,
                  alternateName: ["Jdatna", "أكلات جدتنا"],
                  url: SITE_URL,
                  logo: SITE_URL + "/brand/app-icon-512.png",
                  areaServed: {
                    "@type": "Country",
                    name: "المملكة العربية السعودية",
                  },
                },
                {
                  "@type": "WebSite",
                  "@id": SITE_URL + "/#website",
                  name: SITE_NAME,
                  url: SITE_URL,
                  inLanguage: "ar-SA",
                  publisher: { "@id": SITE_URL + "/#organization" },
                  potentialAction: {
                    "@type": "SearchAction",
                    target: {
                      "@type": "EntryPoint",
                      urlTemplate: SITE_URL + "/browse?q={search_term_string}",
                    },
                    "query-input": "required name=search_term_string",
                  },
                },
              ],
            }}
          />
          <a href="#main" className="skip-link">
            <T k="p.layout.t1" />
          </a>
          <SiteOnly>
            <header className="site-header">
              <CountryBackdrop />
              <Link
                href="/"
                className="brand"
                aria-label={txb("x.pages.layout.brandHomeAria")}
              >
                <Image
                  className="brand-logo"
                  src="/brand/jdatna-symbol.webp"
                  alt=""
                  width={256}
                  height={219}
                  sizes="(max-width: 380px) 76px, (max-width: 850px) 84px, 112px"
                  loading="eager"
                />
                <span>
                  {txb("x.pages.layout.brandName")}
                  {texts["brand.tagline"] && (
                    <small>{texts["brand.tagline"]}</small>
                  )}
                </span>
              </Link>
              <nav
                className="desktop-nav"
                aria-label={txb("x.pages.layout.mainNavAria")}
              >
                <Link href="/">
                  <T k="p.layout.t2" />
                </Link>
                <Link href="/browse">
                  <T k="p.layout.t3" />
                </Link>
                <Link href="/producers">
                  <T k="p.layout.t4" />
                </Link>
                <Link href="/offers">
                  <T k="p.layout.t5" />
                </Link>
                <Link href="/subscriptions">
                  <T k="p.layout.t6" />
                </Link>
                <Link href="/about">
                  <T k="p.layout.t7" />
                </Link>
              </nav>
              <AppearancePicker texts={paletteTexts} template={template} />
              <div className="header-actions">
                <TemplateSwitcher
                  current={template}
                  className="desktop-only"
                  compact
                />
                <FamilyStatusChip place="header" />
                <MessagesLink />
                <AccountLink className="button small" />
              </div>
              {/* جرس «الإشعارات» (قرار المالك 2026-11-27): على الجوال والكمبيوتر للعضو المسجّل. */}
              <NotificationsBell />
              {/* مشاركة التطبيق (قرار المالك 2026-11-27): أيقونة في الرأس على الجوال والكمبيوتر. */}
              <HeaderShare />
              {/* المحادثات ظاهرة دائمًا على الجوال بجانب زر القائمة */}
              <MessagesLink className="mobile-messages" />
              <MobileNavigation
                switcher={<TemplateSwitcher current={template} />}
                tools={
                  <>
                    <AppearancePicker
                      texts={paletteTexts}
                      template={template}
                      labelled
                    />
                    <HeaderShare inMenu />
                  </>
                }
              />
            </header>
            {/* الشريط المتحرك بين الرأس وحزام السدو (طلب المالك 2026-11-30): كان أعلى الصفحة تحت
                شريط حالة الجوال فلا يُقرأ. */}
            {texts["ticker.text"] && (
              <AboutTicker text={texts["ticker.text"]} />
            )}
            <InviteClipboard />
            <PushSetup
              texts={{
                title: texts["push.title"] || "فعّل الإشعارات",
                body: texts["push.body"],
                enable: texts["push.enable"] || "تفعيل الإشعارات",
                later: texts["push.later"] || "لاحقًا",
                ios: texts["push.ios"],
              }}
            />
          </SiteOnly>
          <main id="main">
            <SiteOnly>
              <LocationPrompt />
            </SiteOnly>
            {children}
          </main>
          <BottomNav guest={guest} />
          <NavProgress />
          <SaveToast />
          <ConfirmHost />
          <PopupDismiss />
          <SiteOnly>
            <FamilyWelcome
              texts={{
                "welcome.title": texts["welcome.title"],
                "welcome.subtitle": texts["welcome.subtitle"],
                "welcome.products": texts["welcome.products"],
                "welcome.library": texts["welcome.library"],
                "welcome.categories": texts["welcome.categories"],
              }}
            />
            <OrderReceipt />
            <OrderAlert />
            <PushChime />
            <MessageAlert />
            <AdminMessageAlert />
            {settings["app.installPrompt"] && (
              <InstallPrompt
                appStore={appLinks.showAppStore ? APP_STORE_URL : null}
                playStore={appLinks.showPlayStore ? PLAY_STORE_URL : null}
              />
            )}
            <VerifiedStoreGate>
              <VerifiedStore />
            </VerifiedStoreGate>
            {/* الإدارة تراها دائمًا؛ والمفتاح «footer.stats» يُظهرها للجميع أو يخفيها عن الزوار والأعضاء
                والأسر (طلب المالك 2026-12-17). عدّ الزيارات مستمر للجميع. */}
            {
              <ManagersOnly
                open={settings["footer.stats"]}
                fallback={<VisitStats initial={visits} show={false} />}
              >
                <div className="site-stats-wrap wrap">
                  {/* مربع الإحصائيات (قرار المالك 2026-11-27): أرقام المنصة ثم الزوار، بلا أسماء ولا أسعار.
                فوق التذييل لا داخله، بخط أصغر (طلب المالك 2026-12-14). */}
                  {activity.families + activity.products > 0 ? (
                    <section
                      className="site-stats"
                      aria-labelledby="site-stats-title"
                    >
                      <h2 id="site-stats-title">
                        <T k="stats.title" />
                      </h2>
                      <dl>
                        {(
                          [
                            ["families", "stats.families"],
                            ["products", "stats.products"],
                            ["orders", "stats.orders"],
                          ] as const
                        ).map(([key, label]) => (
                          <div key={key}>
                            <dt>
                              <T k={label} />
                            </dt>
                            <dd>
                              {new Intl.NumberFormat("ar-SA-u-nu-latn").format(
                                activity[key],
                              )}
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <VisitStats initial={visits} />
                    </section>
                  ) : (
                    <VisitStats initial={visits} />
                  )}
                </div>
              </ManagersOnly>
            }
            <footer className="site-footer">
              <div className="footer-top">
                {/* اسم الموقع وتحته أزرار تحميل التطبيق، بلا شعار (شعار الترويسة يكفي) ولا فراغ. */}
                <div className="footer-brand-col">
                  <Link className="footer-brand" href="/">
                    <span>
                      <T k="p.layout.t8" />
                    </span>
                  </Link>
                  <StoreBadges
                    appStore={appLinks.showAppStore ? APP_STORE_URL : null}
                    playStore={appLinks.showPlayStore ? PLAY_STORE_URL : null}
                    texts={{
                      title: texts["store.title"] || "حمّل تطبيق أكلات جدتنا",
                      appStore: texts["store.appStore"] || "حمّل من App Store",
                      googlePlay:
                        texts["store.googlePlay"] || "احصل عليه من Google Play",
                    }}
                  />
                </div>
                <div>
                  <h3>
                    <T k="p.layout.t9" />
                  </h3>
                  <Link href="/browse" prefetch={false}>
                    <T k="p.layout.t10" />
                  </Link>
                  <Link href="/producers" prefetch={false}>
                    <T k="p.layout.t4" />
                  </Link>
                  <Link href="/akalat" prefetch={false}>
                    <T k="p.layout.t11" />
                  </Link>
                  <Link href="/offers" prefetch={false}>
                    <T k="p.layout.t5" />
                  </Link>
                  <Link href="/subscriptions" prefetch={false}>
                    <T k="p.layout.t6" />
                  </Link>
                  <Link href="/orders" prefetch={false}>
                    <T k="p.layout.t12" />
                  </Link>
                </div>
                <div>
                  <h3>
                    <T k="p.layout.t13" />
                  </h3>
                  <Link href="/about" prefetch={false}>
                    <T k="p.layout.t7" />
                  </Link>
                  <Link href="/guide" prefetch={false}>
                    <T k="p.layout.t14" />
                  </Link>
                  <Link href="/privacy" prefetch={false}>
                    <T k="p.layout.t15" />
                  </Link>
                  <Link href="/terms" prefetch={false}>
                    <T k="p.layout.t16" />
                  </Link>
                  <Link href="/support" prefetch={false}>
                    <T k="p.layout.t17" />
                  </Link>
                  <Link href="/recipes" prefetch={false}>
                    <T k="recipes.title" />
                  </Link>
                  <Link href="/suggestions" prefetch={false}>
                    <T k="p.layout.t18" />
                  </Link>
                </div>
              </div>
              <nav
                className="footer-searches"
                aria-label={txb("x.pages.layout.popularSearchesAria")}
              >
                <h3>
                  <T k="p.layout.t19" />
                </h3>
                <p>
                  {/* كل كلمة تفتح صفحة أكلتها في الدليل (محتوى حقيقي)، وما لا صفحة له يفتح البحث. */}
                  {/* الكلمات من «نصوص الموقع» مفصولة بفاصلة (طلب المالك 2026-12-18). */}
                  {txb("footer.popularSearches")
                    .split(/[،,]/)
                    .map((q) => q.trim())
                    .filter(Boolean)
                    .map((q) => {
                      const dish = findDish(q);
                      return (
                        <Link
                          key={q}
                          href={
                            dish
                              ? dishPath(dish)
                              : `/browse?q=${encodeURIComponent(q)}`
                          }
                          prefetch={false}
                        >
                          {q}
                        </Link>
                      );
                    })}
                  <Link href="/akalat" prefetch={false}>
                    <T k="p.layout.t20" />
                  </Link>
                </p>
              </nav>
              <VisitTracker />
              <div className="footer-bottom">
                <span>
                  {txb("footer.copyright", {
                    year: new Date().getFullYear(),
                    brand: txb("x.pages.layout.brandName"),
                  })}
                  {settings["footer.version"] && (
                    <small className="site-version">
                      <T k="x.pages.layout.version" />{" "}
                      <bdi dir="ltr">{SITE_VERSION}</bdi>
                    </small>
                  )}
                  {texts["footer.affiliation"] && (
                    <small className="footer-affiliation">
                      {texts["footer.affiliation"]}
                    </small>
                  )}
                  {settings["footer.legal"] && texts["footer.legal"] && (
                    <small className="footer-affiliation footer-legal">
                      {texts["footer.legal"]}
                    </small>
                  )}
                </span>
                {texts["footer.made"] && (
                  <span>
                    {texts["footer.made"]}
                    {texts["footer.madeMark"] && (
                      <>
                        {" "}
                        <span aria-hidden="true">
                          {texts["footer.madeMark"]}
                        </span>
                      </>
                    )}
                  </span>
                )}
              </div>
            </footer>
          </SiteOnly>
        </SiteTextsProvider>
      </body>
    </html>
  );
}
