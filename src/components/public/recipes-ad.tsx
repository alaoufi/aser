import Link from "next/link";
import { T } from "@/components/site-texts";

/**
 * إعلان متحرك لـ«مكتبة أكلات جدتنا» تحت بطاقات الأسر في الرئيسية (طلب المالك 2026-12-18).
 * الحركة بـCSS فقط (لا JavaScript): لمعة تمر على الخلفية، وقِدر يتصاعد بخاره، وشريط بأحدث أسماء
 * الطبخات يتحرك ويتوقف عند اللمس. من اختار «تقليل الحركة» في جهازه يراه ثابتًا.
 * المكتبة فارغة: الإعلان يدعو لإضافة أول طبخة لا للتصفح (طلب المالك 2026-12-18).
 */
export function RecipesAd({
  title,
  titles,
  count,
}: {
  title: string;
  titles: string[];
  count: number;
}) {
  const empty = count === 0;
  // الشريط يُكرر مرتين ليدور بلا فراغ.
  const strip = titles.length ? [...titles, ...titles] : [];
  return (
    <aside className="recipes-ad" aria-labelledby="recipes-ad-title">
      <Link
        href={empty ? "/recipes/new" : "/recipes"}
        className="recipes-ad-main"
      >
        <span className="recipes-ad-pot" aria-hidden="true">
          <span className="recipes-ad-steam" />
          <span className="recipes-ad-steam" />
          <span className="recipes-ad-steam" />
          🍲
        </span>
        <span className="recipes-ad-copy">
          <small>
            <T k="home.recipesAd.kicker" />
          </small>
          <strong id="recipes-ad-title">{title}</strong>
          <span>
            <T k={empty ? "home.recipesAd.textEmpty" : "home.recipesAd.text"} />
          </span>
        </span>
        <span className="recipes-ad-cta">
          <T k={empty ? "home.recipesAd.ctaEmpty" : "home.recipesAd.cta"} />
        </span>
      </Link>
      {strip.length > 0 && (
        <div className="recipes-ad-strip" aria-hidden="true">
          <div className="recipes-ad-track">
            {strip.map((t, i) => (
              <span key={i}>📜 {t}</span>
            ))}
          </div>
        </div>
      )}
      {!empty && (
        <Link href="/recipes/new" className="recipes-ad-add">
          <T k="home.recipesAd.add" />
        </Link>
      )}
    </aside>
  );
}
