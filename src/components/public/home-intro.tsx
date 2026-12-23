import Link from "next/link";
import type { SiteTexts } from "@/lib/site-texts";
import { textOf } from "@/app/text-of";
import { thumb } from "./ui";

/**
 * «مقدمة الرئيسية» (إعادة بناء أعلى الرئيسية، طلب المالك 2026-12-23): صور أطباق حقيقية من الأسر، وعنوان يذكر
 * مدن الأسر الفعلية، وثلاث خطوات، وزرا «تصفح الأكلات» و«سجّل أسرتك». تُخفى وتُظهر من «الإعدادات ← الرئيسية»،
 * ونصوصها في «نصوص الموقع» تحت «الرئيسية».
 */
export function HomeIntro({
  texts,
  cities,
  dishes,
}: {
  texts: SiteTexts;
  /** أكثر المدن أسرًا معروضة الآن، الأكثر أولًا. */
  cities: string[];
  /** أحدث أطباق لها صور: الاسم والصورة ورابطها. */
  dishes: { id: string; name: string; image: string; family: string }[];
}) {
  const t = textOf(texts);
  const places =
    cities.length > 1
      ? `${cities.slice(0, -1).join("، ")} و${cities.at(-1)}`
      : (cities[0] ?? "");
  const title = places
    ? t("home.intro.title", { cities: places })
    : t("home.intro.titleAll");
  const steps = [
    t("home.intro.step1"),
    t("home.intro.step2"),
    t("home.intro.step3"),
  ].filter(Boolean);
  const shown = dishes.filter((d) => d.image).slice(0, 4);
  return (
    <section className="home-intro wrap" aria-labelledby="home-intro-title">
      <div className="home-intro-text">
        <h2 id="home-intro-title">{title}</h2>
        {t("home.intro.subtitle") && <p>{t("home.intro.subtitle")}</p>}
        {steps.length > 0 && (
          <ol className="home-intro-steps">
            {steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        )}
        <div className="home-intro-actions">
          <Link href="/browse" className="button">
            {t("home.intro.browse")}
          </Link>
          <Link href="/register" className="button secondary">
            {t("home.intro.join")}
          </Link>
        </div>
      </div>
      {shown.length > 0 && (
        <ul
          className="home-intro-dishes"
          aria-label={t("home.intro.dishesAria")}
        >
          {shown.map((d, i) => (
            <li key={d.id}>
              <Link href={`/products/${d.id}`}>
                <img
                  src={thumb(d.image, 320)}
                  srcSet={
                    d.image.startsWith("/api/media/")
                      ? `${thumb(d.image, 160)} 160w, ${thumb(d.image, 320)} 320w, ${thumb(d.image, 440)} 440w`
                      : undefined
                  }
                  sizes="(max-width: 600px) 45vw, 220px"
                  alt=""
                  loading={i < 2 ? "eager" : "lazy"}
                  fetchPriority={i === 0 ? "high" : "auto"}
                  decoding="async"
                />
                <span>
                  <strong>{d.name}</strong>
                  <small>{d.family}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
