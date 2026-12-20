"use client";
import { useCallback, useEffect, useState } from "react";
import { api, s as forms } from "@/components/forms/shared";
import css from "./moderation-admin.module.css";

/**
 * «مراقبة التقييمات والمحادثات» في الإدارة (المرحلة 2، قرار المالك 2026-12-04):
 * - «الرسائل المشبوهة»: ما علّمه الفحص الآلي فقط؛ تُفتح الرسالة وما حولها (يُسجَّل الفتح)، ثم «لا مشكلة» أو
 *   «تنبيه المرسل». لا تُقرأ المحادثات كلها.
 * - «التقييمات»: كلها بالتصفية؛ الإخفاء بسبب مكتوب، والإرجاع. المخفي لا يُحسب في المتوسط ولا الشهادة.
 * - «القواعد والكلمات»: تفعيل كل قاعدة وقائمة الألفاظ المسيئة.
 * نصوص الإدارة بالعربية في الكود (قرار المالك 2026-11-25).
 */
type Tab = "flags" | "ratings" | "rules";
type Reason = "phone" | "link" | "bank" | "abuse";
type Kind = "family" | "product" | "member" | "courier";
const REASON: Record<Reason, string> = {
  phone: "رقم جوال أو واتساب",
  link: "رابط أو حساب تواصل",
  bank: "حساب بنكي أو تحويل",
  abuse: "لفظ مسيء",
};
const KIND: Record<Kind, string> = {
  family: "أسرة",
  product: "منتج",
  member: "عميل",
  courier: "مندوب",
};
type Flag = {
  id: string;
  reasons: Reason[];
  createdAt: string;
  reviewedAt: string | null;
  decision: "ok" | "warned" | null;
  note: string;
  body: string;
  senderName: string;
  senderPhone: string;
  fromCustomer: boolean;
  customerName: string;
  otherName: string;
  reviewedBy: string | null;
};
type Rating = {
  id: string;
  kind: Kind;
  stars: number;
  comment: string;
  createdAt: string;
  hiddenAt: string | null;
  hiddenReason: string;
  hiddenBy: string | null;
  raterName: string;
  raterPhone: string;
  targetName: string;
  familySlug: string | null;
};
type Around = {
  id: string;
  body: string;
  createdAt: string;
  fromCustomer: boolean;
};
const when = (at: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Riyadh",
  }).format(new Date(at));
const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

export function ModerationAdmin() {
  const [tab, setTab] = useState<Tab>("flags");
  const [counts, setCounts] = useState({ flags: 0, low: 0, hidden: 0 });
  const [error, setError] = useState("");
  const loadCounts = useCallback(
    () =>
      api<typeof counts>("/api/admin/moderation")
        .then(setCounts)
        .catch((e) => setError((e as Error).message)),
    [],
  );
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "ratings" || t === "rules" || t === "flags") setTab(t);
    loadCounts();
  }, [loadCounts]);
  return (
    <section className={css.page} aria-labelledby="moderation-title">
      <h1 id="moderation-title" className="sr-only">
        مراقبة التقييمات والمحادثات
      </h1>
      <p className={css.help}>
        لا تقرأ الإدارة المحادثات كلها: يعلّم الفحص الآلي الرسالة المشبوهة فقط،
        وتظهر هنا مع ما حولها، ويُسجَّل كل فتح في «سجل النشاطات». والتقييم
        المسيء أو الكاذب يُخفى بسبب مكتوب، فلا يُحسب في المتوسط ولا في شهادة
        التميز، ويمكن إرجاعه.
      </p>
      <div className={css.tabs} role="group" aria-label="الأقسام">
        {(
          [
            ["flags", `الرسائل المشبوهة (${counts.flags})`],
            ["ratings", `التقييمات (منخفضة ${counts.low})`],
            ["rules", "القواعد والكلمات"],
          ] as [Tab, string][]
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={css.tab}
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className={forms.error}>
          {error}
        </p>
      )}
      {tab === "flags" ? (
        <Flags onChange={loadCounts} />
      ) : tab === "ratings" ? (
        <Ratings onChange={loadCounts} />
      ) : (
        <Rules />
      )}
    </section>
  );
}

function Flags({ onChange }: { onChange: () => void }) {
  const [status, setStatus] = useState<"open" | "reviewed" | "all">("open");
  const [reason, setReason] = useState<Reason | "all">("all");
  const [rows, setRows] = useState<Flag[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [around, setAround] = useState<Around[] | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(
    () =>
      api<{ rows: Flag[] }>(
        `/api/admin/moderation/flags?${new URLSearchParams({ status, reason })}`,
      )
        .then((d) => setRows(d.rows))
        .catch((e) => setError((e as Error).message)),
    [status, reason],
  );
  useEffect(() => {
    load();
  }, [load]);
  async function show(id: string) {
    setOpen(id);
    setAround(null);
    setNote("");
    setError("");
    try {
      setAround(
        (await api<{ messages: Around[] }>(`/api/admin/moderation/flags/${id}`))
          .messages,
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function decide(id: string, decision: "ok" | "warned") {
    setBusy(true);
    setError("");
    try {
      await api(`/api/admin/moderation/flags/${id}`, {
        method: "POST",
        saved:
          decision === "ok"
            ? "حُفظ القرار: الرسالة سليمة، أُزيلت من قائمة البلاغات"
            : "حُفظ القرار: نُبّه المرسل على مخالفته",
        body: JSON.stringify({ decision, note }),
      });
      setOpen(null);
      await load();
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={css.panel}>
      <div className={css.filters}>
        <label className={forms.field}>
          الحالة
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
          >
            <option value="open">بانتظار المراجعة</option>
            <option value="reviewed">تمت مراجعتها</option>
            <option value="all">الكل</option>
          </select>
        </label>
        <label className={forms.field}>
          السبب
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value as typeof reason)}
          >
            <option value="all">كل الأسباب</option>
            {(Object.keys(REASON) as Reason[]).map((r) => (
              <option key={r} value={r}>
                {REASON[r]}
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
      {rows?.length === 0 && (
        <p className={css.empty}>لا توجد رسائل مشبوهة هنا.</p>
      )}
      <ul className={css.list} aria-label="الرسائل المشبوهة">
        {rows?.map((f) => (
          <li key={f.id} className={css.card} data-open={!f.reviewedAt}>
            <div className={css.head}>
              {f.reasons.map((r) => (
                <span key={r} className={css.chip} data-reason={r}>
                  {REASON[r]}
                </span>
              ))}
              <time className={css.muted} dateTime={f.createdAt}>
                {when(f.createdAt)}
              </time>
            </div>
            <p className={css.who}>
              من <strong>{f.senderName}</strong> (
              {f.fromCustomer ? "العميل" : "الأسرة أو المندوب"}) · محادثة{" "}
              {f.customerName} مع {f.otherName}
            </p>
            <p className={css.body}>{f.body}</p>
            {f.reviewedAt ? (
              <p className={css.muted}>
                {f.decision === "warned" ? "نُبّه المرسل" : "لا مشكلة"} ·{" "}
                {f.reviewedBy} · {when(f.reviewedAt)}
                {f.note ? ` · ${f.note}` : ""}
              </p>
            ) : open === f.id ? (
              <div className={css.review}>
                <p className={css.muted}>
                  ما حول الرسالة (ثلاث قبلها وثلاث بعدها):
                </p>
                {around ? (
                  <ol className={css.around} aria-label="ما حول الرسالة">
                    {around.map((m) => (
                      <li
                        key={m.id}
                        data-flagged={m.id === f.id}
                        data-from={m.fromCustomer ? "customer" : "other"}
                      >
                        <span className={css.muted}>
                          {m.fromCustomer ? f.customerName : f.otherName} ·{" "}
                          {when(m.createdAt)}
                        </span>
                        <p>{m.body}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className={css.muted}>جارٍ التحميل…</p>
                )}
                <label className={forms.field}>
                  ملاحظة (اختياري، تظهر للإدارة فقط)
                  <input
                    value={note}
                    maxLength={300}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
                <div className={css.actions}>
                  <button
                    type="button"
                    className={forms.buttonSecondary}
                    disabled={busy}
                    onClick={() => decide(f.id, "ok")}
                  >
                    لا مشكلة
                  </button>
                  <button
                    type="button"
                    className={forms.button}
                    disabled={busy}
                    onClick={() => decide(f.id, "warned")}
                  >
                    تنبيه المرسل
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className={forms.buttonSecondary}
                onClick={() => show(f.id)}
              >
                مراجعة
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Ratings({ onChange }: { onChange: () => void }) {
  const [show, setShow] = useState<"all" | "low" | "comment" | "hidden">("low");
  const [kind, setKind] = useState<Kind | "all">("all");
  const [q, setQ] = useState("");
  const [asked, setAsked] = useState("");
  const [rows, setRows] = useState<Rating[] | null>(null);
  const [hiding, setHiding] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(
    () =>
      api<{ rows: Rating[] }>(
        `/api/admin/moderation/ratings?${new URLSearchParams({ show, kind, q: asked })}`,
      )
        .then((d) => setRows(d.rows))
        .catch((e) => setError((e as Error).message)),
    [show, kind, asked],
  );
  useEffect(() => {
    load();
  }, [load]);
  async function set(id: string, hidden: boolean) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/admin/moderation/ratings/${id}`, {
        method: "POST",
        saved: "حُدّث ظهور التقييم",
        body: JSON.stringify({ hidden, reason: hidden ? reason : "" }),
      });
      setHiding(null);
      setReason("");
      await load();
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={css.panel}>
      <form
        className={css.filters}
        onSubmit={(e) => {
          e.preventDefault();
          setAsked(q.trim());
        }}
      >
        <label className={forms.field}>
          العرض
          <select
            value={show}
            onChange={(e) => setShow(e.target.value as typeof show)}
          >
            <option value="low">المنخفضة (نجمتان فأقل)</option>
            <option value="comment">التي فيها تعليق</option>
            <option value="hidden">المخفية</option>
            <option value="all">الكل</option>
          </select>
        </label>
        <label className={forms.field}>
          المقيَّم
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
          >
            <option value="all">الكل</option>
            {(Object.keys(KIND) as Kind[]).map((k) => (
              <option key={k} value={k}>
                {KIND[k]}
              </option>
            ))}
          </select>
        </label>
        <label className={forms.field}>
          بحث بالاسم أو الجوال أو التعليق
          <input
            value={q}
            maxLength={80}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <button type="submit" className={forms.buttonSecondary}>
          بحث
        </button>
      </form>
      {error && (
        <p role="alert" className={forms.error}>
          {error}
        </p>
      )}
      {rows?.length === 0 && <p className={css.empty}>لا توجد تقييمات هنا.</p>}
      <ul className={css.list} aria-label="التقييمات">
        {rows?.map((r) => (
          <li key={r.id} className={css.card} data-hidden={Boolean(r.hiddenAt)}>
            <div className={css.head}>
              <span
                className={css.stars}
                role="img"
                aria-label={`${r.stars} من 5`}
              >
                {stars(r.stars)}
              </span>
              <span className={css.chip}>{KIND[r.kind]}</span>
              <strong>
                {r.familySlug ? (
                  <a
                    href={`/producers/${r.familySlug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {r.targetName}
                  </a>
                ) : (
                  r.targetName
                )}
              </strong>
              <time className={css.muted} dateTime={r.createdAt}>
                {when(r.createdAt)}
              </time>
            </div>
            <p className={css.who}>
              من {r.raterName} · <bdi dir="ltr">{r.raterPhone}</bdi>
            </p>
            {r.comment.trim() && <p className={css.body}>{r.comment}</p>}
            {r.hiddenAt ? (
              <div className={css.actions}>
                <p className={css.hiddenNote}>
                  مخفي: {r.hiddenReason} · {r.hiddenBy} · {when(r.hiddenAt)}
                </p>
                <button
                  type="button"
                  className={forms.buttonSecondary}
                  disabled={busy}
                  onClick={() => set(r.id, false)}
                >
                  إرجاع التقييم
                </button>
              </div>
            ) : hiding === r.id ? (
              <form
                className={css.review}
                onSubmit={(e) => {
                  e.preventDefault();
                  set(r.id, true);
                }}
              >
                <label className={forms.field}>
                  سبب الإخفاء (يظهر للإدارة فقط)
                  <input
                    value={reason}
                    minLength={3}
                    maxLength={300}
                    required
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <div className={css.actions}>
                  <button
                    type="submit"
                    className={forms.button}
                    disabled={busy}
                  >
                    إخفاء التقييم
                  </button>
                  <button
                    type="button"
                    className={forms.buttonSecondary}
                    onClick={() => setHiding(null)}
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                className={forms.buttonSecondary}
                onClick={() => {
                  setHiding(r.id);
                  setReason("");
                }}
              >
                إخفاء…
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Rules() {
  const [rules, setRules] = useState<Record<Reason, boolean> | null>(null);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ rules: Record<Reason, boolean>; words: string[] }>(
      "/api/admin/moderation/settings",
    )
      .then((d) => {
        setRules(d.rules);
        setWords(d.words.join("\n"));
      })
      .catch((e) => setError((e as Error).message));
  }, []);
  if (!rules) return error ? <p className={forms.error}>{error}</p> : null;
  return (
    <form
      className={css.panel}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        setNote("");
        try {
          const saved = await api<{ words: string[] }>(
            "/api/admin/moderation/settings",
            {
              method: "PUT",
              saved: "حُفظت الكلمات الممنوعة",
              body: JSON.stringify({
                rules,
                words: words
                  .split(/[\n،,]/)
                  .map((w) => w.trim())
                  .filter((w) => w.length >= 2),
              }),
            },
          );
          setWords(saved.words.join("\n"));
          setNote("حُفظت القواعد، وتُطبَّق على الرسائل الجديدة.");
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset className={css.rules}>
        <legend>ما يعلّمه الفحص الآلي</legend>
        {(Object.keys(REASON) as Reason[]).map((r) => (
          <label key={r} className={css.check}>
            <input
              type="checkbox"
              checked={rules[r]}
              onChange={(e) => setRules({ ...rules, [r]: e.target.checked })}
            />
            {REASON[r]}
          </label>
        ))}
      </fieldset>
      <label className={forms.field}>
        الألفاظ المسيئة (كلمة في كل سطر، والحروف والتشكيل تُوحَّد تلقائيًا)
        <textarea
          rows={10}
          value={words}
          onChange={(e) => setWords(e.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className={forms.error}>
          {error}
        </p>
      )}
      {note && (
        <p role="status" className={css.muted}>
          {note}
        </p>
      )}
      <button type="submit" className={forms.button} disabled={busy}>
        حفظ القواعد
      </button>
    </form>
  );
}
