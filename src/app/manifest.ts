import type { MetadataRoute } from "next";
import { textOf } from "@/app/text-of";
import {
  APP_STORE_URL,
  PLAY_STORE_URL,
  getAppLinks,
  getSiteTexts,
} from "@/server/settings";

/** تعريف التطبيق: يُثبَّت الموقع على الجوال كتطبيق بأيقونة ويفتح بلا شريط المتصفح. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  // الاسم والوصف والاختصارات من «نصوص الموقع» (طلب المالك 2026-12-18).
  const [texts, links] = await Promise.all([
    getSiteTexts().catch(() => ({})),
    getAppLinks().catch(() => null),
  ]);
  const t = textOf(texts);
  // تطبيقا المتجرين حين يظهران (2026-12-18): المتصفح يعرفهما، ويبقى تثبيت الموقع نفسه متاحًا.
  const related = [
    ...(links?.showPlayStore
      ? [{ platform: "play", url: PLAY_STORE_URL, id: "com.jdatna.app" }]
      : []),
    ...(links?.showAppStore
      ? [{ platform: "itunes", url: APP_STORE_URL }]
      : []),
  ];
  return {
    id: "/",
    name: t("app.manifest.name"),
    short_name: t("app.manifest.name"),
    description: t("app.manifest.description"),
    lang: "ar",
    dir: "rtl",
    start_url: "/?source=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4ead9",
    theme_color: "#2e1d12",
    categories: ["food", "shopping", "lifestyle"],
    ...(related.length
      ? { related_applications: related, prefer_related_applications: false }
      : {}),
    icons: [
      {
        src: "/brand/app-icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/app-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/app-icon-maskable-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/brand/app-icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      { name: t("app.manifest.table"), url: "/table" },
      { name: t("app.manifest.chats"), url: "/messages" },
      { name: t("app.manifest.orders"), url: "/orders" },
    ],
  };
}
