"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, s } from "@/components/forms/shared";
import { askConfirm } from "@/components/public/confirm-host";
import css from "./recipe-book.module.css";

/**
 * «طباعة كتاب» من مكتبة الطبخات (طلب المالك 2026-12-19): مسودات الكتب، ومحرر الكتاب (البيانات والنصوص
 * والفصول والطبخات المختارة وتعديلها في نسخة الكتاب وحدها)، وصفحة الكتاب المطبوع من الغلاف إلى الخاتمة.
 * نصوص الإدارة بالعربية في الكود (قرار المالك 2026-12-17).
 */
type BookRecipe = {
  sourceId: string | null;
  title: string;
  byline: string;
  ingredients: string;
  method: string;
  benefits: string;
  notes: string;
  image: string | null;
};
type Chapter = {
  id: string;
  title: string;
  intro: string;
  recipes: BookRecipe[];
};
type Book = {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  publisher: string;
  isbn: string;
  depositNo: string;
  edition: string;
  year: string;
  place: string;
  rights: string;
  dedication: string;
  intro: string;
  closing: string;
  backCover: string;
  cover: Cover;
  chapters: Chapter[];
  updatedAt: string;
};
type Cover = "sadu" | "palm" | "saffron" | "classic" | "najdi";
/** نماذج الغلاف: الاسم الظاهر للإدارة. */
const COVERS: [Cover, string][] = [
  ["sadu", "سدو بني"],
  ["palm", "نخيل أخضر"],
  ["saffron", "زعفران ذهبي"],
  ["classic", "كلاسيكي بإطار"],
  ["najdi", "نجدي بنقش"],
];
type Summary = {
  id: string;
  title: string;
  updatedAt: string;
  chapters: number;
  recipes: number;
};
type Source = {
  id: string;
  title: string;
  byline: string;
  ingredients: string;
  method: string;
  benefits: string;
  notes: string;
  images: string[];
  /** أذن الكاتب بنشرها في الكتاب المطبوع («أسمح بنشرها في كتاب أكلات جدتنا المطبوع»). */
  allowShare: boolean;
};
/** صف التبويبات نفسه في «مكتبة أكلات جدتنا»، و«طباعة كتاب» المختار (طلب المالك 2026-12-19). */
function RecipesTabs() {
  return (
    <>
      <h2>مكتبة أكلات جدتنا</h2>
      <div className={s.actions} role="group" aria-label="الحالة">
        {(
          [
            ["pending", "بانتظار المراجعة"],
            ["approved", "منشورة"],
            ["rejected", "مرفوضة"],
          ] as const
        ).map(([k, label]) => (
          <Link
            key={k}
            className={s.buttonSecondary}
            href={`/admin/recipes?status=${k}`}
          >
            {label}
          </Link>
        ))}
        <Link
          className={s.button}
          href="/admin/recipes/book"
          aria-current="page"
        >
          📖 طباعة كتاب
        </Link>
      </div>
    </>
  );
}
const when = (at: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Riyadh",
  }).format(new Date(at));

/** قائمة مسودات الكتب، و«كتاب جديد» بنصوص مقترحة جاهزة. */
export function RecipeBooks() {
  const [books, setBooks] = useState<Summary[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () =>
    api<{ books: Summary[] }>("/api/admin/recipe-books")
      .then((d) => setBooks(d.books))
      .catch((e) => setError((e as Error).message));
  useEffect(() => {
    void load();
  }, []);
  async function create() {
    setBusy(true);
    setError("");
    try {
      const b = await api<Book>("/api/admin/recipe-books", {
        method: "POST",
        saved: "أُنشئ كتاب جديد بنصوص مقترحة",
      });
      window.location.assign(`/admin/recipes/book/${b.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  async function remove(b: Summary) {
    if (
      !(await askConfirm(`حذف مسودة كتاب «${b.title}» نهائيًا؟`, {
        danger: true,
      }))
    )
      return;
    try {
      await api(`/api/admin/recipe-books/${b.id}`, {
        method: "DELETE",
        saved: "حُذفت مسودة الكتاب",
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <section aria-labelledby="books-title">
      <RecipesTabs />
      <h3 id="books-title">طباعة كتاب الطبخات</h3>
      <p className={s.muted}>
        اختر من الطبخات المنشورة ما يدخل الكتاب، ورتبها في فصول، وعدّل نصوصها
        للكتاب وحده دون تغيير الطبخة في الموقع. ثم «معاينة وطباعة» لتطبعه أو
        تحفظه PDF. كل النصوص جاهزة باقتراح يمكنك تعديله، عدا الردمك ورقم الإيداع
        واسم الكاتب.
      </p>
      <p>
        <button
          type="button"
          className={s.button}
          disabled={busy}
          onClick={create}
        >
          📖 كتاب جديد
        </button>
      </p>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      {!books && !error && <p role="status">جارٍ التحميل…</p>}
      {books?.length === 0 && (
        <p className={s.notice}>لا توجد مسودات بعد. ابدأ بـ«كتاب جديد».</p>
      )}
      {books && books.length > 0 && (
        <ul className={css.books} aria-label="مسودات الكتب">
          {books.map((b) => (
            <li key={b.id} className={s.card}>
              <strong>{b.title}</strong>
              <small className={s.muted}>
                {b.chapters} فصول · {b.recipes} طبخة · آخر تعديل{" "}
                {when(b.updatedAt)}
              </small>
              <div className={s.actions}>
                <Link className={s.button} href={`/admin/recipes/book/${b.id}`}>
                  فتح وتعديل
                </Link>
                <Link
                  className={s.buttonSecondary}
                  href={`/admin/recipes/book/${b.id}/print`}
                >
                  معاينة وطباعة
                </Link>
                <button
                  type="button"
                  className={s.danger}
                  onClick={() => remove(b)}
                >
                  حذف
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const FIELDS: [keyof Book, string, "line" | "text", string?][] = [
  ["title", "عنوان الكتاب", "line"],
  ["subtitle", "العنوان الفرعي", "line"],
  ["author", "إعداد / تأليف", "line", "يتغير مع كل طبعة"],
  ["publisher", "الناشر", "line"],
  ["isbn", "ردمك (ISBN)", "line", "يتغير مع كل طبعة"],
  ["depositNo", "رقم الإيداع", "line", "يتغير مع كل طبعة"],
  ["edition", "الطبعة", "line"],
  ["year", "سنة النشر", "line"],
  ["place", "مكان النشر", "line"],
  ["rights", "حقوق الطبع", "text"],
  ["dedication", "الإهداء", "text"],
  ["intro", "المقدمة", "text"],
  ["closing", "الخاتمة", "text"],
  ["backCover", "نص الغلاف الخلفي", "text"],
];

/** محرر الكتاب: البيانات والنصوص، والفصول، والطبخات المختارة بنسخة الكتاب. */
export function RecipeBookEditor({ id }: { id: string }) {
  const [book, setBook] = useState<Book | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [open, setOpen] = useState<string>("");
  useEffect(() => {
    // ردّ طلب أُلغي (تأثير يعاد، أو كتاب آخر) لا يكتب فوق تعديلات بدأت بعد ردّ أحدث: كان يعيد الغلاف
    // للنموذج الافتراضي بعد اختياره (الفحص الكامل 2026-12-24).
    let live = true;
    api<Book>(`/api/admin/recipe-books/${id}`)
      .then((b) => live && setBook(b))
      .catch((e) => live && setError((e as Error).message));
    api<{ recipes: Source[] }>("/api/admin/recipes?status=approved")
      // الكتاب لا يضم إلا ما أذن كاتبه بنشره فيه (قرار المالك 2026-12-19).
      .then((d) => live && setSources(d.recipes.filter((x) => x.allowShare)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id]);
  // تنبيه قبل مغادرة الصفحة بتعديلات غير محفوظة.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  if (!book)
    return error ? (
      <p role="alert" className={s.error}>
        {error}
      </p>
    ) : (
      <p role="status">جارٍ التحميل…</p>
    );
  const update = (next: Book) => {
    setBook(next);
    setDirty(true);
  };
  const setChapter = (i: number, c: Chapter) =>
    update({
      ...book,
      chapters: book.chapters.map((x, k) => (k === i ? c : x)),
    });
  const move = <T,>(list: T[], i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return list;
    const copy = [...list];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    return copy;
  };
  const used = new Set(
    book.chapters.flatMap((c) => c.recipes.map((r) => r.sourceId)),
  );
  async function save() {
    if (!book) return;
    setBusy(true);
    setError("");
    try {
      const { id: _id, updatedAt: _u, ...content } = book;
      setBook(
        await api<Book>(`/api/admin/recipe-books/${id}`, {
          method: "PUT",
          saved: "حُفظ الكتاب",
          body: JSON.stringify(content),
        }),
      );
      setDirty(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const total = book.chapters.reduce((n, c) => n + c.recipes.length, 0);
  return (
    <section aria-labelledby="book-title" className={css.editor}>
      <RecipesTabs />
      <p>
        <Link href="/admin/recipes/book">← كل الكتب</Link>
      </p>
      <h3 id="book-title">{book.title}</h3>
      <p className={s.muted}>
        {book.chapters.length} فصول · {total} طبخة. التعديل هنا على نسخة الكتاب
        وحدها ولا يغيّر الطبخة المنشورة.
      </p>
      <div className={css.bar}>
        <button
          type="button"
          className={s.button}
          disabled={busy || !dirty}
          onClick={save}
        >
          {busy ? "جارٍ الحفظ…" : dirty ? "حفظ الكتاب" : "محفوظ ✓"}
        </button>
        <Link
          className={s.buttonSecondary}
          href={`/admin/recipes/book/${id}/print`}
          onClick={(e) => {
            if (dirty) {
              e.preventDefault();
              setError("احفظ الكتاب أولًا ثم افتح المعاينة.");
            }
          }}
        >
          🖨️ معاينة وطباعة
        </Link>
      </div>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}

      <fieldset className={s.card}>
        <legend>تصميم الغلاف</legend>
        <div className={css.covers} role="radiogroup" aria-label="تصميم الغلاف">
          {COVERS.map(([key, label]) => (
            <label key={key} className={css.coverChoice}>
              <input
                type="radio"
                name="cover"
                checked={book.cover === key}
                onChange={() => update({ ...book, cover: key })}
              />
              <span
                className={`${css.cover} ${css[`cover_${key}`]} ${css.coverMini}`}
                aria-hidden="true"
              >
                <span className={css.coverMark}>✦ ✦ ✦</span>
                <strong>{book.title}</strong>
              </span>
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <details className={s.card} open>
        <summary>
          <strong>بيانات الكتاب ونصوصه</strong>
        </summary>
        <div className={css.fields}>
          {FIELDS.map(([key, label, kind, hint]) => (
            // biome-ignore lint/a11y/noLabelWithoutControl: الحقل داخل الوسم (input أو textarea حسب النوع)
            <label key={key} className={css.field}>
              <span>
                {label}
                {hint && <small className={s.muted}> ({hint})</small>}
              </span>
              {kind === "line" ? (
                <input
                  value={book[key] as string}
                  onChange={(e) => update({ ...book, [key]: e.target.value })}
                />
              ) : (
                <textarea
                  rows={key === "intro" ? 8 : 4}
                  value={book[key] as string}
                  onChange={(e) => update({ ...book, [key]: e.target.value })}
                />
              )}
            </label>
          ))}
        </div>
      </details>

      <h3>الفصول والطبخات</h3>
      {book.chapters.map((c, i) => (
        <fieldset key={c.id} className={`${s.card} ${css.chapter}`}>
          <legend>الفصل {i + 1}</legend>
          <label className={css.field}>
            <span>عنوان الفصل</span>
            <input
              value={c.title}
              onChange={(e) => setChapter(i, { ...c, title: e.target.value })}
            />
          </label>
          <label className={css.field}>
            <span>
              تمهيد الفصل <small className={s.muted}>(اختياري)</small>
            </span>
            <textarea
              rows={2}
              value={c.intro}
              onChange={(e) => setChapter(i, { ...c, intro: e.target.value })}
            />
          </label>
          <div className={s.actions}>
            <button
              type="button"
              className={s.buttonSecondary}
              disabled={i === 0}
              onClick={() =>
                update({ ...book, chapters: move(book.chapters, i, -1) })
              }
            >
              ↑ قدّم الفصل
            </button>
            <button
              type="button"
              className={s.buttonSecondary}
              disabled={i === book.chapters.length - 1}
              onClick={() =>
                update({ ...book, chapters: move(book.chapters, i, 1) })
              }
            >
              ↓ أخّر الفصل
            </button>
            <button
              type="button"
              className={s.danger}
              onClick={async () => {
                if (
                  await askConfirm(
                    `حذف فصل «${c.title}»${c.recipes.length ? ` وطبخاته (${c.recipes.length}) من الكتاب` : ""}؟ الطبخات تبقى في الموقع.`,
                    { danger: true },
                  )
                )
                  update({
                    ...book,
                    chapters: book.chapters.filter((_, k) => k !== i),
                  });
              }}
            >
              حذف الفصل
            </button>
          </div>
          <ol className={css.recipes} aria-label={`طبخات ${c.title}`}>
            {c.recipes.map((r, j) => {
              const key = `${c.id}-${j}`;
              const setRecipe = (next: BookRecipe) =>
                setChapter(i, {
                  ...c,
                  recipes: c.recipes.map((x, k) => (k === j ? next : x)),
                });
              return (
                <li key={key} className={css.recipe}>
                  <div className={css.recipeHead}>
                    <strong>{r.title}</strong>
                    <small className={s.muted}>{r.byline}</small>
                    <span className={css.recipeTools}>
                      <button
                        type="button"
                        className={s.buttonSecondary}
                        aria-expanded={open === key}
                        onClick={() => setOpen(open === key ? "" : key)}
                      >
                        {open === key ? "إغلاق" : "تعديل بتصرف"}
                      </button>
                      <button
                        type="button"
                        className={s.buttonSecondary}
                        aria-label={`قدّم ${r.title}`}
                        disabled={j === 0}
                        onClick={() =>
                          setChapter(i, {
                            ...c,
                            recipes: move(c.recipes, j, -1),
                          })
                        }
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className={s.buttonSecondary}
                        aria-label={`أخّر ${r.title}`}
                        disabled={j === c.recipes.length - 1}
                        onClick={() =>
                          setChapter(i, {
                            ...c,
                            recipes: move(c.recipes, j, 1),
                          })
                        }
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className={s.danger}
                        onClick={async () => {
                          if (
                            await askConfirm(
                              `إخراج «${r.title}» من الكتاب؟ تبقى الطبخة في الموقع.`,
                              { danger: true },
                            )
                          )
                            setChapter(i, {
                              ...c,
                              recipes: c.recipes.filter((_, k) => k !== j),
                            });
                        }}
                      >
                        إخراج
                      </button>
                    </span>
                  </div>
                  {open === key && (
                    <div className={css.fields}>
                      {(
                        [
                          ["title", "اسم الطبخة", 1],
                          ["byline", "الكاتب كما يظهر", 1],
                          ["ingredients", "المكونات والمقادير", 6],
                          ["method", "الطريقة", 8],
                          ["benefits", "فوائدها", 3],
                          ["notes", "ملاحظات", 3],
                        ] as const
                      ).map(([f, label, rows]) => (
                        // biome-ignore lint/a11y/noLabelWithoutControl: الحقل داخل الوسم (input أو textarea)
                        <label key={f} className={css.field}>
                          <span>{label}</span>
                          {rows === 1 ? (
                            <input
                              value={r[f]}
                              onChange={(e) =>
                                setRecipe({ ...r, [f]: e.target.value })
                              }
                            />
                          ) : (
                            <textarea
                              rows={rows}
                              value={r[f]}
                              onChange={(e) =>
                                setRecipe({ ...r, [f]: e.target.value })
                              }
                            />
                          )}
                        </label>
                      ))}
                      {r.image && (
                        <label className={css.check}>
                          <input
                            type="checkbox"
                            checked
                            onChange={() => setRecipe({ ...r, image: null })}
                          />
                          صورة الطبخة في الكتاب (أزل العلامة لإخفائها)
                        </label>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <label className={css.field}>
            <span>أضف طبخة منشورة لهذا الفصل</span>
            <select
              value=""
              onChange={(e) => {
                const src = sources.find((x) => x.id === e.target.value);
                if (!src) return;
                setChapter(i, {
                  ...c,
                  recipes: [
                    ...c.recipes,
                    {
                      sourceId: src.id,
                      title: src.title,
                      byline: src.byline,
                      ingredients: src.ingredients,
                      method: src.method,
                      benefits: src.benefits,
                      notes: src.notes,
                      image: src.images[0] ?? null,
                    },
                  ],
                });
              }}
            >
              <option value="">
                — اختر من {sources.filter((x) => !used.has(x.id)).length} طبخة
                أذن كاتبها بالنشر ولم تدخل الكتاب —
              </option>
              {sources
                .filter((x) => !used.has(x.id))
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title} — {x.byline}
                  </option>
                ))}
            </select>
          </label>
        </fieldset>
      ))}
      <p>
        <button
          type="button"
          className={s.buttonSecondary}
          disabled={book.chapters.length >= 40}
          onClick={() =>
            update({
              ...book,
              chapters: [
                ...book.chapters,
                {
                  id: `c${Date.now().toString(36)}`,
                  title: `فصل ${book.chapters.length + 1}`,
                  intro: "",
                  recipes: [],
                },
              ],
            })
          }
        >
          ➕ أضف فصلًا
        </button>
      </p>
      <div className={css.bar}>
        <button
          type="button"
          className={s.button}
          disabled={busy || !dirty}
          onClick={save}
        >
          {busy ? "جارٍ الحفظ…" : dirty ? "حفظ الكتاب" : "محفوظ ✓"}
        </button>
      </div>
    </section>
  );
}

const paras = (t: string) =>
  t
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

/**
 * الكتاب كما يُطبع: الغلاف، وصفحة البيانات (الردمك والإيداع والحقوق)، والإهداء، والمقدمة، والفهرس، ثم كل فصل
 * بصفحة عنوانه وطبخاته (كل طبخة من صفحة جديدة)، والخاتمة، والغلاف الخلفي. الفارغ لا يظهر.
 */
export function RecipeBookPrint({ id }: { id: string }) {
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Book>(`/api/admin/recipe-books/${id}`)
      .then(setBook)
      .catch((e) => setError((e as Error).message));
  }, [id]);
  if (!book)
    return error ? (
      <p role="alert" className={s.error}>
        {error}
      </p>
    ) : (
      <p role="status">جارٍ التحميل…</p>
    );
  const chapters = book.chapters.filter((c) => c.recipes.length);
  const info: [string, string][] = (
    [
      ["عنوان الكتاب", book.title],
      ["إعداد", book.author],
      ["الناشر", book.publisher],
      ["الطبعة", book.edition],
      ["سنة النشر", book.year],
      ["مكان النشر", book.place],
      ["ردمك", book.isbn],
      ["رقم الإيداع", book.depositNo],
    ] as [string, string][]
  ).filter(([, v]) => v.trim());
  return (
    <div className={css.printWrap}>
      <div className={`${css.printBar} no-print`}>
        <Link href={`/admin/recipes/book/${id}`}>← العودة للتعديل</Link>
        <button
          type="button"
          className={s.button}
          onClick={() => {
            const before = document.title;
            document.title = book.title;
            window.print();
            document.title = before;
          }}
        >
          🖨️ طباعة أو حفظ PDF
        </button>
        <small className={s.muted}>
          في نافذة الطباعة اختر «حفظ كـ PDF» أو الطابعة، ومقاس A5 أو A4.
        </small>
      </div>
      <article className={css.book} aria-label={book.title} dir="rtl">
        <section
          className={`${css.page} ${css.cover} ${css[`cover_${book.cover}`]}`}
        >
          <p className={css.coverMark} aria-hidden="true">
            ✦ ✦ ✦
          </p>
          <h1>{book.title}</h1>
          {book.subtitle && <p className={css.subtitle}>{book.subtitle}</p>}
          {book.author && <p className={css.author}>{book.author}</p>}
          <p className={css.publisher}>{book.publisher}</p>
        </section>

        <section
          className={`${css.page} ${css.info}`}
          aria-label="بيانات الكتاب"
        >
          <dl>
            {info.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>
                  <bdi>{v}</bdi>
                </dd>
              </div>
            ))}
          </dl>
          {book.rights && <p className={css.rights}>{book.rights}</p>}
        </section>

        {book.dedication.trim() && (
          <section
            className={`${css.page} ${css.dedication}`}
            aria-label="الإهداء"
          >
            <p>{book.dedication}</p>
          </section>
        )}

        {book.intro.trim() && (
          <section className={css.page} aria-labelledby="book-intro">
            <h2 id="book-intro">المقدمة</h2>
            {paras(book.intro).map((p) => (
              <p key={p}>{p}</p>
            ))}
          </section>
        )}

        {chapters.length > 0 && (
          <section className={css.page} aria-labelledby="book-toc">
            <h2 id="book-toc">الفهرس</h2>
            <ol className={css.toc}>
              {chapters.map((c, i) => (
                <li key={c.id}>
                  <strong>
                    الفصل {i + 1}: {c.title}
                  </strong>
                  <ol>
                    {c.recipes.map((r) => (
                      <li key={`${c.id}-${r.title}`}>{r.title}</li>
                    ))}
                  </ol>
                </li>
              ))}
            </ol>
          </section>
        )}

        {chapters.map((c, i) => (
          <div key={c.id}>
            <section className={`${css.page} ${css.chapterPage}`}>
              <p className={css.chapterNo}>الفصل {i + 1}</p>
              <h2>{c.title}</h2>
              {c.intro.trim() && <p>{c.intro}</p>}
            </section>
            {c.recipes.map((r) => (
              <section
                key={`${c.id}-${r.title}`}
                className={`${css.page} ${css.recipePage}`}
                aria-label={r.title}
              >
                <h3>{r.title}</h3>
                {r.byline && <p className={css.byline}>بقلم: {r.byline}</p>}
                {r.image && <img src={r.image} alt={r.title} />}
                {r.ingredients.trim() && (
                  <>
                    <h4>المكونات والمقادير</h4>
                    <ul className={css.ingredients}>
                      {r.ingredients
                        .split("\n")
                        .map((x) => x.trim())
                        .filter(Boolean)
                        .map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                    </ul>
                  </>
                )}
                {r.method.trim() && (
                  <>
                    <h4>الطريقة</h4>
                    {paras(r.method.replace(/\n/g, "\n\n")).map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                  </>
                )}
                {r.benefits.trim() && (
                  <>
                    <h4>فوائدها</h4>
                    <p>{r.benefits}</p>
                  </>
                )}
                {r.notes.trim() && (
                  <>
                    <h4>ملاحظات</h4>
                    <p>{r.notes}</p>
                  </>
                )}
              </section>
            ))}
          </div>
        ))}

        {book.closing.trim() && (
          <section className={css.page} aria-labelledby="book-closing">
            <h2 id="book-closing">الخاتمة</h2>
            {paras(book.closing).map((p) => (
              <p key={p}>{p}</p>
            ))}
          </section>
        )}

        {book.backCover.trim() && (
          <section
            className={`${css.page} ${css.back} ${css[`cover_${book.cover}`]}`}
            aria-label="الغلاف الخلفي"
          >
            <p>{book.backCover}</p>
          </section>
        )}
      </article>
    </div>
  );
}
