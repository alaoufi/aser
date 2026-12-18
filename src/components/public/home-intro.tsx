import Link from "next/link";
import { T } from "@/components/site-texts";
import { thumb } from "@/components/public/ui";

export type IntroDish = {
  id: string;
  name: string;
  image: string;
  href: string;
};

/**
 * مقدمة الرئيسية (البند 2 من خطة التحسين، 2026-12-18): صور أطباق حقيقية من الأسر، وعنوان يشرح
 * القيمة مع مدن الأسر الفعلية (لا تُعرض التغطية وطنية)، وثلاث خطوات، وزرا «تصفح الأكلات» و«سجّل أسرتك».
 * العنوان هو h1 الصفحة. الصور مصغّرة (w=240) ولا تؤخر الصفحة.
 */
export function HomeIntro({
  dishes,
  cities,
  more,
  stepsLabel,
}: {
  dishes: IntroDish[];
  cities: string[];
  more: boolean;
  stepsLabel: string;
}) {
  return (
    <section className="home-intro wrap" aria-labelledby="home-intro-title">
      <div className="home-intro-copy">
        <h1 id="home-intro-title">
          <T k="home.intro.title" />
        </h1>
        {cities.length > 0 && (
          <p className="home-intro-where">
            <T k="home.intro.where" vars={{ cities: cities.join(" و") }} />
            {more && (
              <>
                {" "}
                <T k="home.intro.more" />
              </>
            )}
          </p>
        )}
        <p className="home-intro-sub">
          <T k="home.intro.sub" />
        </p>
        <div className="home-intro-actions">
          <Link className="button" href="/browse">
            <T k="home.intro.browse" />
          </Link>
          <Link className="button secondary" href="/register">
            <T k="home.intro.join" />
          </Link>
        </div>
      </div>
      {dishes.length > 0 && (
        <ul className="home-intro-dishes">
          {dishes.map((d) => (
            <li key={d.id}>
              <Link href={d.href} title={d.name}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={thumb(d.image, 240)}
                  alt={d.name}
                  width={120}
                  height={120}
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ol className="home-intro-steps" aria-label={stepsLabel}>
        {(["1", "2", "3"] as const).map((n) => (
          <li key={n}>
            <span className="home-intro-num" aria-hidden="true">
              {n}
            </span>
            <span>
              <strong>
                <T k={`home.intro.step${n}`} />
              </strong>
              <small>
                <T k={`home.intro.step${n}Hint`} />
              </small>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
