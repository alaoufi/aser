"use client";
import { askConfirm } from "@/components/public/confirm-host";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, s } from "@/components/forms/shared";

/**
 * مراجعة «مكتبة الطبخات» (طلب المالك 2026-12-16): الطبخة لا تظهر للعامة حتى تُعتمد.
 * «اعتماد» ينشرها، و«رفض» بسبب مكتوب يصل لكاتبها، و«حذف» يزيلها وصورها.
 * نصوص الإدارة بالعربية في الكود (قرار المالك 2026-11-25).
 */
type Status = "pending" | "approved" | "rejected";
type Recipe = {
  id: string;
  title: string;
  ingredients: string;
  method: string;
  benefits: string;
  notes: string;
  authorName: string;
  useRealName: boolean;
  allowShare: boolean;
  status: Status;
  reviewNote: string;
  createdAt: string;
  byline: string;
  images: string[];
  likes: number;
  pdfDownloads: number;
  shares: number;
  views: number;
  categoryId: string | null;
  category: string | null;
  suggestedCategoryId: string | null;
};
type Data = {
  recipes: Recipe[];
  counts: Partial<Record<Status, number>>;
  /** أقسام الموقع نفسها؛ تُدار من «الأقسام» فيكون التحكم واحدًا (طلب المالك 2026-12-20). */
  categories: { id: string; label: string }[];
  uncategorized: number;
};
type AutoResult = {
  done: { title: string; category: string }[];
  left: string[];
};
const LABEL: Record<Status, string> = {
  pending: "بانتظار المراجعة",
  approved: "منشورة",
  rejected: "مرفوضة",
};
const when = (at: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Riyadh",
  }).format(new Date(at));
const pre = { whiteSpace: "pre-wrap", overflowWrap: "anywhere" } as const;

export function RecipesAdmin() {
  const [status, setStatus] = useState<Status>("pending");
  // العودة من تبويب «طباعة كتاب» إلى حالة بعينها (?status=approved).
  useEffect(() => {
    const st = new URLSearchParams(window.location.search).get("status");
    if (st === "approved" || st === "rejected") setStatus(st);
  }, []);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState<AutoResult | null>(null);
  const load = useCallback(
    (st: Status) =>
      api<Data>(`/api/admin/recipes?status=${st}`)
        .then((d) => {
          setData(d);
          setError("");
        })
        .catch((e) => setError((e as Error).message)),
    [],
  );
  useEffect(() => {
    void load(status);
  }, [load, status]);
  async function act(id: string, action: string, note = "") {
    setBusy(true);
    try {
      setData(
        await api<Data>(`/api/admin/recipes?status=${status}`, {
          method: "PUT",
          saved: (() => {
            const title = data?.recipes.find((r) => r.id === id)?.title ?? "";
            return action === "approve"
              ? `نُشرت طبخة «${title}» وأُبلغ كاتبها`
              : action === "reject"
                ? `رُفضت طبخة «${title}» وأُبلغ كاتبها بالسبب`
                : `حُذفت طبخة «${title}»`;
          })(),
          body: JSON.stringify({ id, action, note }),
        }),
      );
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function setCategory(id: string, categoryId: string) {
    setBusy(true);
    try {
      setData(
        await api<Data>(`/api/admin/recipes/category?status=${status}`, {
          method: "PUT",
          saved: `حُفظ تصنيف طبخة «${data?.recipes.find((r) => r.id === id)?.title ?? ""}»: ${data?.categories.find((c) => c.id === categoryId)?.label ?? "بلا تصنيف"}`,
          body: JSON.stringify({ id, categoryId: categoryId || null }),
        }),
      );
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function autoCategorize() {
    if (
      !(await askConfirm(
        `تصنيف ${data?.uncategorized ?? 0} طبخة بلا تصنيف تلقائيًا من أسمائها؟ ما لا يُعرف قسمه يبقى لتصنفه بيدك، وتستطيع تغيير أي تصنيف بعدها.`,
        { yes: "نعم، صنّفها" },
      ))
    )
      return;
    setBusy(true);
    try {
      const r = await api<Data & AutoResult>(
        `/api/admin/recipes/category?status=${status}`,
        {
          method: "POST",
          saved: false,
          body: "{}",
        },
      );
      setData(r);
      setAuto({ done: r.done, left: r.left });
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const label = (id: string | null) =>
    data?.categories.find((c) => c.id === id)?.label ?? "";
  return (
    <section aria-labelledby="recipes-admin-title">
      <h2 id="recipes-admin-title">مكتبة أكلات جدتنا</h2>
      <p className={s.muted}>
        يضيف الأعضاء طبخاتهم، ولا تظهر في «مكتبة أكلات جدتنا» حتى تعتمدها. الرفض
        يحتاج سببًا يصل للكاتب.
      </p>
      <p className={s.muted}>
        تصنيفات الطبخات هي أقسام الموقع نفسها: إضافتها وتسميتها وإخفاؤها من{" "}
        <Link href="/admin/categories">الأقسام</Link>، فتتغير في المتجر والمكتبة
        معًا.
      </p>
      {data && data.uncategorized > 0 && (
        <div className={s.notice} role="group" aria-label="طبخات بلا تصنيف">
          <p>
            {data.uncategorized} طبخة بلا تصنيف (في كل الحالات). التصنيف
            التلقائي يقترح قسمها من اسمها.
          </p>
          <button
            type="button"
            className={s.button}
            disabled={busy}
            onClick={autoCategorize}
          >
            🏷️ صنّف الطبخات تلقائيًا
          </button>
        </div>
      )}
      {auto && (
        <div className={s.notice} role="status">
          <p>
            صُنّفت {auto.done.length} طبخة
            {auto.left.length
              ? `، وبقيت ${auto.left.length} تحتاج تصنيفًا يدويًا: ${auto.left.join("، ")}`
              : "."}
          </p>
          {auto.done.length > 0 && (
            <ul>
              {auto.done.map((d) => (
                <li key={d.title + d.category}>
                  {d.title} ← {d.category}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className={s.actions} role="group" aria-label="الحالة">
        {(Object.keys(LABEL) as Status[]).map((k) => (
          <button
            key={k}
            type="button"
            className={status === k ? s.button : s.buttonSecondary}
            aria-pressed={status === k}
            onClick={() => setStatus(k)}
          >
            {LABEL[k]} ({data?.counts[k] ?? 0})
          </button>
        ))}
        {/* «طباعة كتاب» تبويب بجانب الحالات بالشكل نفسه (طلب المالك 2026-12-19). */}
        <Link className={s.buttonSecondary} href="/admin/recipes/book">
          📖 طباعة كتاب
        </Link>
      </div>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      {!data && !error && <p role="status">جارٍ التحميل…</p>}
      {data && data.recipes.length === 0 && (
        <p className={s.notice}>لا توجد طبخات {LABEL[status]}.</p>
      )}
      {data?.recipes.map((r) => (
        <article key={r.id} className={s.card} aria-label={r.title}>
          <h3>{r.title}</h3>
          <p className={s.muted}>
            {r.byline}
            {r.useRealName
              ? " (اسمه الحقيقي)"
              : ` (الاسم الظاهر؛ كتبه: ${r.authorName})`}{" "}
            · {when(r.createdAt)} ·{" "}
            {r.allowShare
              ? "يأذن بنشرها في الكتاب"
              : "لا يأذن بنشرها في الكتاب"}
          </p>
          <div className={s.actions}>
            <label>
              التصنيف{" "}
              <select
                aria-label={`تصنيف ${r.title}`}
                value={r.categoryId ?? ""}
                disabled={busy}
                onChange={(e) => void setCategory(r.id, e.target.value)}
              >
                <option value="">بلا تصنيف</option>
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            {!r.categoryId && r.suggestedCategoryId && (
              <button
                type="button"
                className={s.buttonSecondary}
                disabled={busy}
                onClick={() =>
                  void setCategory(r.id, r.suggestedCategoryId ?? "")
                }
              >
                اعتمد المقترح: {label(r.suggestedCategoryId)}
              </button>
            )}
          </div>
          {r.status === "approved" && (
            <p className={s.muted}>
              👁 {r.views} مشاهدة · ♥ {r.likes} إعجاب · 📄 {r.pdfDownloads} تنزيل
              PDF · ↗ {r.shares} مشاركة
            </p>
          )}
          {r.images.length > 0 && (
            <div className="recipe-thumbs">
              {r.images.map((src) => (
                <img key={src} src={src} alt="" loading="lazy" />
              ))}
            </div>
          )}
          <h4>المكونات والمقادير</h4>
          <p style={pre}>{r.ingredients}</p>
          <h4>الطريقة</h4>
          <p style={pre}>{r.method}</p>
          {r.benefits && (
            <>
              <h4>الفوائد</h4>
              <p style={pre}>{r.benefits}</p>
            </>
          )}
          {r.notes && (
            <>
              <h4>ملاحظات</h4>
              <p style={pre}>{r.notes}</p>
            </>
          )}
          {r.status === "rejected" && r.reviewNote && (
            <p className={s.notice}>سبب الرفض: {r.reviewNote}</p>
          )}
          <div className={s.actions}>
            {r.status !== "approved" && (
              <button
                type="button"
                className={s.button}
                disabled={busy}
                onClick={() => act(r.id, "approve")}
              >
                اعتماد ونشر
              </button>
            )}
            {r.status !== "rejected" && (
              <button
                type="button"
                className={s.buttonSecondary}
                disabled={busy}
                onClick={() => {
                  const note = window.prompt("سبب الرفض (يصل للكاتب):");
                  if (note?.trim()) void act(r.id, "reject", note.trim());
                }}
              >
                رفض
              </button>
            )}
            <a className={s.buttonSecondary} href={`/recipes/${r.id}`}>
              عرض الصفحة
            </a>
            <button
              type="button"
              className={s.danger}
              disabled={busy}
              onClick={async () => {
                if (
                  await askConfirm(`حذف «${r.title}» نهائيًا؟`, {
                    danger: true,
                  })
                )
                  void act(r.id, "delete");
              }}
            >
              حذف
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
