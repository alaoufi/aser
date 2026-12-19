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
};
type Data = { recipes: Recipe[]; counts: Partial<Record<Status, number>> };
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
          saved: "حُفظ قرار الطبخة",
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
  return (
    <section aria-labelledby="recipes-admin-title">
      <h2 id="recipes-admin-title">مكتبة أكلات جدتنا</h2>
      <p className={s.muted}>
        يضيف الأعضاء طبخاتهم، ولا تظهر في «مكتبة أكلات جدتنا» حتى تعتمدها. الرفض
        يحتاج سببًا يصل للكاتب.
      </p>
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
