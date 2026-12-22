"use client";
import { askConfirm } from "@/components/public/confirm-host";
import { useEffect, useRef, useState } from "react";
import { api, s } from "@/components/forms/shared";
import css from "./messages-admin.module.css";
import { knownName } from "@/lib/member-name";
import { Linkify } from "@/components/public/linkify";

/**
 * «مراسلة الأعضاء والأسر» (طلب المالك 2026-12-18): رسالة بعنوان ونص، وصورة ورابط اختياريين، لعضو أو
 * أكثر أو للجميع، والفئة: الأعضاء أو الأسر المنتجة أو الاثنان. تصل إشعارًا، وتُفتح في صفحتها.
 * نصوص الإدارة بالعربية في الكود (قرار المالك 2026-12-17: «بدون لوحة الإدارة»).
 */
type Audience = "members" | "families" | "both";
type Person = {
  id: string;
  name: string;
  family: string | null;
  kind: "member" | "family";
};
type Sent = {
  id: string;
  title: string;
  body: string;
  link: string | null;
  image: boolean;
  audience: Audience;
  target: "all" | "selected";
  createdAt: string;
  recipients: number;
  reads: number;
  /** تقرير الوصول للجوال (2026-12-22)؛ صفر للرسائل الأقدم. */
  pushed?: number;
  noDevice?: number;
  failed?: number;
};
/** صفحات الموقع الجاهزة لخانة الرابط (طلب المالك 2026-12-18)، بدل نسخ الرابط ولصقه. */
const SITE = "https://jdtna.sa";
const SITE_LINKS = [
  { name: "مكتبة أكلات جدتنا", url: `${SITE}/recipes` },
  { name: "إضافة طبخة للمكتبة", url: `${SITE}/recipes/new` },
  { name: "الأسر المنتجة", url: `${SITE}/producers` },
  { name: "طبخات اليوم", url: `${SITE}/browse` },
  { name: "مائدة اليوم", url: `${SITE}/table` },
  { name: "الأكلات الشعبية", url: `${SITE}/akalat` },
  { name: "العروض الخاصة", url: `${SITE}/offers` },
  { name: "الاشتراكات", url: `${SITE}/subscriptions` },
  { name: "تسجيل أسرة منتجة", url: `${SITE}/register` },
  { name: "دليل المستخدم", url: `${SITE}/guide` },
  { name: "حكايتنا", url: `${SITE}/about` },
  { name: "تواصل معنا", url: `${SITE}/support` },
  { name: "الصفحة الرئيسية", url: `${SITE}/` },
];
const AUDIENCE: Record<Audience, string> = {
  members: "الأعضاء",
  families: "الأسر المنتجة",
  both: "الأعضاء والأسر",
};
const when = (at: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Riyadh",
  }).format(new Date(at));
/**
 * الأسرة باسمها المعلن (قرار المالك 2026-12-18: «الدارج في كل مكان هو الاسم المعلن، وفي المستخدمين بالإدارة
 * يظهر الاثنان»)، والعضو باسمه، و«عضو بلا اسم» لمن سجّل بلا اسم (الاسم المؤقت «عضو جديد» لا يُعرض).
 */
const who = (p: Person) =>
  p.kind === "family" && p.family
    ? p.family
    : knownName(p.name) || "عضو بلا اسم";

export function MessagesAdmin() {
  const [audience, setAudience] = useState<Audience>("both");
  const [target, setTarget] = useState<"all" | "selected">("all");
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ items: Person[]; total: number }>({
    items: [],
    total: 0,
  });
  const [picked, setPicked] = useState<Person[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [sent, setSent] = useState<Sent[] | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  // نتيجة الإرسال (نجاح أو تعذر) تُعرض بجوار الزر وتُجلب إلى الشاشة حتى لا تفوت المرسل.
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (done || error)
      result.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [done, error]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const loadSent = () =>
    api<Sent[]>("/api/admin/messages")
      .then(setSent)
      .catch((e) => setError((e as Error).message));
  useEffect(() => {
    void loadSent();
  }, []);
  // البحث مع الكتابة (بعد توقف قصير)، وعدد الفئة كلها لخيار «الجميع».
  useEffect(() => {
    const t = setTimeout(() => {
      api<{ items: Person[]; total: number }>(
        `/api/admin/messages/recipients?audience=${audience}&q=${encodeURIComponent(q)}`,
      )
        .then(setFound)
        .catch((e) => setError((e as Error).message));
    }, 250);
    return () => clearTimeout(t);
  }, [audience, q]);

  function changeAudience(a: Audience) {
    setAudience(a);
    // من اختير لا يبقى إن لم يعد من الفئة.
    setPicked((list) =>
      a === "both"
        ? list
        : list.filter((p) => (a === "families") === (p.kind === "family")),
    );
  }
  const toggle = (p: Person) =>
    setPicked((list) =>
      list.some((x) => x.id === p.id)
        ? list.filter((x) => x.id !== p.id)
        : [...list, p],
    );
  const count = target === "all" ? found.total : picked.length;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setDone("");
    if (
      !(await askConfirm(
        `إرسال «${title.trim()}» إلى ${count} ${target === "all" ? `(كل ${AUDIENCE[audience]})` : "مستلم"}؟`,
      ))
    )
      return;
    setBusy(true);
    try {
      const form = new FormData();
      form.set(
        "data",
        JSON.stringify({
          title,
          body,
          link,
          audience,
          target,
          ids: target === "selected" ? picked.map((p) => p.id) : [],
        }),
      );
      if (image) form.set("image", image);
      const r = await api<{ recipients: number }>("/api/admin/messages", {
        method: "POST",
        body: form,
        // رسالة صريحة بدل «تم الحفظ» (ملاحظة المالك 2026-12-18).
        saved: false,
      });
      setDone(`✓ تم الإرسال بنجاح إلى ${r.recipients}.`);
      setTitle("");
      setBody("");
      setLink("");
      setImage(null);
      setPicked([]);
      void loadSent();
    } catch (e) {
      // الرسالة تبقى في النموذج كما كُتبت، والسبب ظاهر.
      const reason = (e as Error).message;
      setError(
        `تعذر الإرسال: ${reason} رسالتك محفوظة في النموذج كما هي${reason.includes("حاول") ? "." : "، حاول مرة ثانية."}`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>مراسلة الأعضاء والأسر</h1>
      <p className={s.muted}>
        رسالة تصل إشعارًا في الجرس والجوال، ويفتحها المستلم في صفحتها بالصورة
        والرابط.
      </p>
      <form onSubmit={send} className={css.form} aria-label="رسالة جديدة">
        <fieldset className={css.box}>
          <legend>المستلمون</legend>
          <label className={css.field}>
            الفئة
            <select
              value={audience}
              onChange={(e) => changeAudience(e.target.value as Audience)}
            >
              <option value="both">الأعضاء والأسر</option>
              <option value="members">الأعضاء</option>
              <option value="families">الأسر المنتجة</option>
            </select>
          </label>
          <div className={css.choices}>
            <label className={css.choice}>
              <input
                type="radio"
                name="target"
                checked={target === "all"}
                onChange={() => setTarget("all")}
              />
              الجميع ({found.total})
            </label>
            <label className={css.choice}>
              <input
                type="radio"
                name="target"
                checked={target === "selected"}
                onChange={() => setTarget("selected")}
              />
              أشخاص محددون
            </label>
          </div>
          {target === "selected" && (
            <>
              <label className={css.field}>
                ابحث بالاسم أو اسم الأسرة أو الجوال
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </label>
              <ul aria-label="نتائج البحث" className={css.people}>
                {found.items.map((p) => (
                  <li key={p.id}>
                    <label className={css.choice}>
                      <input
                        type="checkbox"
                        checked={picked.some((x) => x.id === p.id)}
                        onChange={() => toggle(p)}
                      />
                      {who(p)} — {p.kind === "family" ? "أسرة" : "عضو"}
                    </label>
                  </li>
                ))}
              </ul>
              <p className={css.hint}>
                المختارون ({picked.length}):{" "}
                {picked.map((p) => who(p)).join("، ") || "لا أحد"}
              </p>
            </>
          )}
        </fieldset>
        <fieldset className={css.box}>
          <legend>الرسالة</legend>
          <label className={css.field}>
            عنوان الرسالة
            <input
              value={title}
              maxLength={120}
              required
              onChange={(e) => setTitle(e.target.value)}
            />
            <span className={css.count}>{title.length} من 120</span>
          </label>
          <label className={css.field}>
            نص الرسالة
            <textarea
              value={body}
              maxLength={2000}
              rows={9}
              required
              onChange={(e) => setBody(e.target.value)}
            />
            <span className={css.count}>{body.length} من 2000</span>
          </label>
          <label className={css.field}>
            صورة (اختياري)
            <span className={css.hint}>JPEG أو PNG حتى 5 ميجابايت</span>
            <input
              type="file"
              accept="image/jpeg,image/png"
              onChange={(e) => setImage(e.target.files?.[0] ?? null)}
            />
          </label>
          <label className={css.field}>
            اختر صفحة من الموقع للرابط
            <select
              value={SITE_LINKS.some((l) => l.url === link) ? link : ""}
              onChange={(e) => setLink(e.target.value)}
            >
              <option value="">— رابط آخر أو بلا رابط —</option>
              {SITE_LINKS.map((l) => (
                <option key={l.url} value={l.url}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label className={css.field}>
            رابط (اختياري)
            <span className={css.hint}>
              يُملأ من القائمة أعلاه، أو الصق أي رابط يبدأ بـ https://
            </span>
            <input
              type="url"
              dir="ltr"
              placeholder="https://"
              value={link}
              maxLength={500}
              onChange={(e) => setLink(e.target.value)}
            />
          </label>
        </fieldset>
        <button
          type="submit"
          className={`button ${css.send}`}
          disabled={busy || !count || !title.trim() || !body.trim()}
        >
          {busy ? "جارٍ الإرسال…" : `إرسال إلى ${count}`}
        </button>
        <div ref={result}>
          {error && (
            <p className={s.error} role="alert">
              {error}
            </p>
          )}
          {done && (
            <p className={s.notice} role="status">
              {done}
            </p>
          )}
        </div>
      </form>
      <h2>الرسائل المرسلة</h2>
      {!sent ? (
        <p role="status">جارٍ التحميل…</p>
      ) : sent.length ? (
        <ul aria-label="الرسائل المرسلة" className={css.sent}>
          {sent.map((m) => (
            <li key={m.id} className={s.card}>
              <strong>{m.title}</strong>
              <small className={css.hint}>
                {AUDIENCE[m.audience]} ·{" "}
                {m.target === "all" ? "الجميع" : "محددون"} · وصلت {m.recipients}{" "}
                · قرأها {m.reads} · {when(m.createdAt)}
                {m.pushed || m.noDevice || m.failed ? (
                  <>
                    <br />
                    وصل إشعار الجوال إلى {m.pushed ?? 0} · بلا إشعارات مفعّلة{" "}
                    {m.noDevice ?? 0} · تعذّر الإرسال إلى {m.failed ?? 0}
                  </>
                ) : null}
              </small>
              {open === m.id ? (
                <div className={css.preview}>
                  {m.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/admin/messages/${m.id}/image`}
                      alt=""
                      className={css.previewImage}
                    />
                  )}
                  <p className={css.previewBody}>
                    <Linkify text={m.body} />
                  </p>
                  {m.link && (
                    <a
                      className="button secondary"
                      href={m.link}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                    >
                      فتح الرابط ↗
                    </a>
                  )}
                </div>
              ) : (
                <p className={css.previewBody}>
                  {m.body.length > 140 ? `${m.body.slice(0, 140)}…` : m.body}
                </p>
              )}
              {m.link && open !== m.id && (
                <p className={css.hint}>
                  الرابط:{" "}
                  <a
                    href={m.link}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    dir="ltr"
                  >
                    {m.link}
                  </a>
                </p>
              )}
              <button
                type="button"
                className="button light"
                aria-expanded={open === m.id}
                onClick={() => setOpen(open === m.id ? null : m.id)}
              >
                {open === m.id ? "إخفاء" : "عرض الرسالة كما تصل"}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.muted}>لم تُرسل رسالة بعد.</p>
      )}
    </section>
  );
}
