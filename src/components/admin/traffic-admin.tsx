"use client";
import { useCallback, useEffect, useState } from "react";
import { api, s as forms } from "@/components/forms/shared";
import css from "./traffic-admin.module.css";

/**
 * «مصادر الزوار والمناطق» (طلب المالك 2026-12-06 بعد إعلان تيك توك): من أين جاء الزوار، ومن أي منطقة،
 * وكم منهم حقيقي متفاعل، وكم خرج سريعًا، وكم مشكوك فيه، وأين يتوقف التسجيل. نصوص الإدارة بالعربية في الكود.
 */
type Metrics = {
  sessions: number;
  visitors: number;
  real: number;
  bounce: number;
  suspicious: number;
  avgSeconds: number;
  signupOpened: number;
  otpRequested: number;
  otpFailed: number;
  registered: number;
};
type Row = Metrics & { key: string | number };
type Report = {
  days: number;
  source: string;
  sources: string[];
  totals: Metrics;
  bySource: Row[];
  byRegion: Row[];
  byCity: Row[];
  byCountry: Row[];
  byDevice: Row[];
  byInApp: Row[];
  byNetwork: Row[];
  byCampaign: Row[];
  byDay: Row[];
  byHour: Row[];
  otpErrors: { key: string; n: number }[];
};

const SOURCES: Record<string, string> = {
  tiktok: "تيك توك",
  snapchat: "سناب شات",
  instagram: "إنستقرام",
  facebook: "فيسبوك",
  x: "إكس (تويتر)",
  google: "بحث Google",
  bing: "بحث Bing",
  whatsapp: "واتساب",
  telegram: "تيليجرام",
  youtube: "يوتيوب",
  app: "تطبيق الجوال",
  other: "مواقع أخرى",
  direct: "دخول مباشر (بلا مصدر)",
};
const NETWORKS: Record<string, string> = {
  mobile: "شركة اتصالات",
  isp: "مزوّد إنترنت آخر",
  hosting: "مركز بيانات (مشكوك فيه)",
  unknown: "غير معروفة",
};
const IN_APP: Record<string, string> = {
  browser: "متصفح عادي",
  tiktok: "داخل تطبيق تيك توك",
  snapchat: "داخل سناب شات",
  instagram: "داخل إنستقرام",
  facebook: "داخل فيسبوك",
  x: "داخل إكس",
  whatsapp: "داخل واتساب",
  telegram: "داخل تيليجرام",
};
const DEVICES: Record<string, string> = {
  mobile: "جوال",
  tablet: "تابلت",
  desktop: "كمبيوتر",
  other: "غير معروف",
};
const OS: Record<string, string> = {
  ios: "آيفون",
  android: "أندرويد",
  windows: "ويندوز",
  mac: "ماك",
  linux: "لينكس",
  other: "أخرى",
};
const sourceName = (k: string) => SOURCES[k] ?? k;
let regionNames: Intl.DisplayNames | null = null;
const countryName = (code: string) => {
  if (code === "??") return "غير معروفة";
  try {
    regionNames ??= new Intl.DisplayNames(["ar"], { type: "region" });
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
};
const num = (n: number) => n.toLocaleString("ar-SA-u-nu-latn");
const pct = (part: number, all: number) =>
  all ? `${Math.round((part / all) * 100)}٪` : "—";
const seconds = (n: number) =>
  n >= 60 ? `${Math.floor(n / 60)} د ${n % 60} ث` : `${n} ث`;

function Bars({
  title,
  help,
  rows,
  label,
  empty = "لا زيارات بعد.",
}: {
  title: string;
  help?: string;
  rows: Row[];
  label: (r: Row) => string;
  empty?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.sessions));
  return (
    <section className={css.card} aria-label={title}>
      <h2>{title}</h2>
      {help && <p className={css.muted}>{help}</p>}
      {!rows.length ? (
        <p className={css.muted}>{empty}</p>
      ) : (
        <ul className={css.rows}>
          {rows.map((r) => (
            <li key={String(r.key)}>
              <div className={css.rowHead}>
                <strong>{label(r)}</strong>
                <span>
                  {num(r.sessions)} زيارة · {num(r.visitors)} زائر
                </span>
              </div>
              <div className={css.bar} aria-hidden="true">
                <i
                  data-k="real"
                  style={{ width: `${(r.real / max) * 100}%` }}
                />
                <i
                  data-k="bounce"
                  style={{ width: `${(r.bounce / max) * 100}%` }}
                />
                <i
                  data-k="suspicious"
                  style={{ width: `${(r.suspicious / max) * 100}%` }}
                />
              </div>
              <p className={css.stats}>
                حقيقي متفاعل <b>{num(r.real)}</b> ({pct(r.real, r.sessions)}) ·
                خروج سريع {num(r.bounce)} · مشكوك فيه {num(r.suspicious)}
                {r.real > 0 && <> · متوسط البقاء {seconds(r.avgSeconds)}</>}
                {(r.signupOpened > 0 || r.registered > 0) && (
                  <>
                    {" "}
                    · فتح التسجيل {num(r.signupOpened)} · سجّل{" "}
                    <b>{num(r.registered)}</b>
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function TrafficAdmin() {
  const [days, setDays] = useState("7");
  const [source, setSource] = useState("");
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(
    () =>
      api<Report>(`/api/admin/traffic?${new URLSearchParams({ days, source })}`)
        .then((d) => {
          setData(d);
          setError("");
        })
        .catch((e) => setError((e as Error).message)),
    [days, source],
  );
  useEffect(() => {
    load();
  }, [load]);
  const t = data?.totals;
  // أفضل منطقة للتركيز: أكثر زوار حقيقيين، بشرط عدد معقول.
  const focus = data?.byRegion
    .filter((r) => r.key !== "غير معروفة" && r.real >= 3)
    .sort((a, b) => b.real - a.real)[0];
  const tiktokInApp = data?.byInApp.find((r) => r.key === "tiktok");
  return (
    <section className={css.page} aria-labelledby="traffic-title">
      <h1 id="traffic-title" className="sr-only">
        مصادر الزوار والمناطق
      </h1>
      <p className={css.help}>
        لكل زيارة مصدرها (تيك توك، سناب، بحث Google…) ومنطقتها وجهازها،
        وتُصنَّف:
        <b> حقيقي متفاعل</b> (لمس الصفحة أو مرّر أو بقي 10 ثوانٍ أو فتح صفحتين)،
        و<b>خروج سريع</b> (فتح وخرج بلا تفاعل)، و<b>مشكوك فيه</b> (شبكة مركز
        بيانات، أو متصفح آلي، أو تكرار غير طبيعي من الزائر نفسه). المنطقة
        والمدينة من عنوان IP تقريبية على شبكات الجوال، والدولة دقيقة. لا يُحفظ
        عنوان IP. حسابات الإدارة لا تُحسب. أضف لرابط إعلانك{" "}
        <bdi dir="ltr">?utm_source=tiktok&amp;utm_campaign=eid1</bdi> ليُعرف
        زوار كل حملة (غيّر eid1 باسم حملتك بالإنجليزية).
      </p>
      <div className={css.filters}>
        <label className={forms.field}>
          الفترة
          <select value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="1">اليوم</option>
            <option value="7">آخر 7 أيام</option>
            <option value="30">آخر 30 يومًا</option>
            <option value="90">آخر 90 يومًا</option>
          </select>
        </label>
        <label className={forms.field}>
          المصدر
          <select value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">كل المصادر</option>
            {(data?.sources ?? []).map((k) => (
              <option key={k} value={k}>
                {sourceName(k)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p role="alert" className={forms.error}>
          {error}
        </p>
      )}
      {!data && !error && <p role="status">جارٍ التحميل…</p>}
      {t && (
        <>
          <dl className={css.totals}>
            <div>
              <dt>الزيارات</dt>
              <dd>{num(t.sessions)}</dd>
              <small>{num(t.visitors)} زائر مختلف</small>
            </div>
            <div data-k="real">
              <dt>حقيقي متفاعل</dt>
              <dd>{num(t.real)}</dd>
              <small>
                {pct(t.real, t.sessions)} · متوسط البقاء {seconds(t.avgSeconds)}
              </small>
            </div>
            <div data-k="bounce">
              <dt>خروج سريع</dt>
              <dd>{num(t.bounce)}</dd>
              <small>{pct(t.bounce, t.sessions)}</small>
            </div>
            <div data-k="suspicious">
              <dt>مشكوك فيه</dt>
              <dd>{num(t.suspicious)}</dd>
              <small>{pct(t.suspicious, t.sessions)}</small>
            </div>
          </dl>
          <section className={css.card} aria-label="رحلة التسجيل">
            <h2>رحلة التسجيل</h2>
            <ol className={css.funnel}>
              <li>
                <span>فتحوا نموذج «حساب جديد»</span>
                <b>{num(t.signupOpened)}</b>
              </li>
              <li>
                <span>طلبوا رمز التحقق</span>
                <b>{num(t.otpRequested)}</b>
              </li>
              <li data-bad={t.otpFailed > 0}>
                <span>تعذّر طلب الرمز</span>
                <b>{num(t.otpFailed)}</b>
              </li>
              <li>
                <span>أكملوا التسجيل</span>
                <b>{num(t.registered)}</b>
              </li>
            </ol>
            {data.otpErrors.length > 0 && (
              <ul className={css.errors} aria-label="أسباب تعذر الرمز">
                {data.otpErrors.map((e) => (
                  <li key={e.key}>
                    {e.key} <b>({num(e.n)})</b>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {(focus || (tiktokInApp && tiktokInApp.sessions > 0)) && (
            <section className={css.card} aria-label="ملاحظات للتسويق">
              <h2>ملاحظات للتسويق</h2>
              <ul className={css.notes}>
                {focus && (
                  <li>
                    أكثر منطقة بزوار حقيقيين: <b>{String(focus.key)}</b> (
                    {num(focus.real)} زيارة حقيقية،{" "}
                    {pct(focus.real, focus.sessions)} من زياراتها).
                  </li>
                )}
                {tiktokInApp && tiktokInApp.sessions > 0 && (
                  <li>
                    زيارات من داخل تطبيق تيك توك: {num(tiktokInApp.sessions)}،
                    منها حقيقي متفاعل{" "}
                    {pct(tiktokInApp.real, tiktokInApp.sessions)}.
                  </li>
                )}
              </ul>
            </section>
          )}
          <div className={css.grid}>
            <Bars
              title="المصادر"
              rows={data.bySource}
              label={(r) => sourceName(String(r.key))}
            />
            <Bars
              title="مناطق المملكة"
              help="من عنوان IP، تقريبية على شبكات الجوال."
              rows={data.byRegion}
              label={(r) => String(r.key)}
            />
            <Bars
              title="المدن"
              rows={data.byCity}
              label={(r) => String(r.key)}
            />
            <Bars
              title="الدول"
              rows={data.byCountry}
              label={(r) => countryName(String(r.key))}
            />
            <Bars
              title="الحملات (utm_campaign)"
              rows={data.byCampaign}
              label={(r) => (r.key === "—" ? "بلا اسم حملة" : String(r.key))}
            />
            <Bars
              title="أين فُتح الرابط"
              rows={data.byInApp}
              label={(r) => IN_APP[String(r.key)] ?? String(r.key)}
            />
            <Bars
              title="الجهاز"
              rows={data.byDevice}
              label={(r) => {
                const [d, o] = String(r.key).split("·");
                return `${DEVICES[d] ?? d} · ${OS[o] ?? o}`;
              }}
            />
            <Bars
              title="نوع الشبكة"
              help="مركز البيانات أقوى علامة على الزائر الوهمي (أو من يستعمل VPN)."
              rows={data.byNetwork}
              label={(r) => NETWORKS[String(r.key)] ?? String(r.key)}
            />
            <Bars
              title="ساعات اليوم (بتوقيت الرياض)"
              help="أنسب أوقات نشر الإعلان: الساعات الأكثر زوارًا حقيقيين."
              rows={data.byHour}
              label={(r) => `${String(r.key).padStart(2, "0")}:00`}
            />
            <Bars
              title="الأيام"
              rows={data.byDay}
              label={(r) => String(r.key)}
            />
          </div>
        </>
      )}
    </section>
  );
}
