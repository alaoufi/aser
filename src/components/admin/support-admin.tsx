"use client";
import { useCallback, useEffect, useState } from "react";
import { api, s as forms } from "@/components/forms/shared";
import css from "./support-admin.module.css";

/**
 * «رسائل المستخدمين» في الإدارة (المرحلة 2، 2026-12-02؛ المرجع «أي خدمة» AYK-046): رسائل الأعضاء
 * للإدارة، المفتوحة أولًا، والرد عليها في المحادثة نفسها، والإغلاق وإعادة الفتح. ?t= يفتح محادثة.
 */
type Status = "open" | "answered" | "closed";
type Topic = "support" | "complaint" | "suggestion" | "admin";
type Row = {
  id: string;
  topic: Topic;
  subject: string;
  status: Status;
  updatedAt: string;
  userName: string;
  userPhone: string;
  unread: number;
  lastBody: string;
};
type Thread = Omit<Row, "unread" | "lastBody"> & {
  messages: {
    id: string;
    fromAdmin: boolean;
    body: string;
    createdAt: string;
  }[];
};
const TOPIC: Record<Topic, string> = {
  support: "دعم ومساعدة",
  complaint: "شكوى",
  suggestion: "اقتراح",
  admin: "للإدارة",
};
const STATUS: Record<Status, string> = {
  open: "بانتظار الرد",
  answered: "تم الرد",
  closed: "مغلقة",
};
const FILTERS: [Status | "all", string][] = [
  ["open", "بانتظار الرد"],
  ["answered", "تم الرد"],
  ["closed", "مغلقة"],
  ["all", "الكل"],
];
const when = (at: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Riyadh",
  }).format(new Date(at));

export function SupportAdmin() {
  const [status, setStatus] = useState<Status | "all">("open");
  const [topic, setTopic] = useState<Topic | "all">("all");
  const [q, setQ] = useState("");
  const [asked, setAsked] = useState("");
  // البحث مع الكتابة بلا زر (طلب المالك 2026-12-23: «أي مكان فيه بحث نفس الإجراء»).
  useEffect(() => {
    const t = setTimeout(() => setAsked(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<Thread | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<{ rows: Row[]; counts: Record<string, number> }>(
      `/api/admin/support?${new URLSearchParams({ status, topic, q: asked })}`,
    )
      .then((d) => {
        setRows(d.rows);
        setCounts(d.counts);
      })
      .catch((e) => setError((e as Error).message));
  }, [status, topic, asked]);
  useEffect(() => {
    load();
  }, [load]);
  const show = useCallback(
    (id: string) =>
      api<Thread>(`/api/admin/support/${id}`)
        .then((t) => {
          setOpen(t);
          setError("");
        })
        .catch((e) => setError((e as Error).message)),
    [],
  );
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t");
    if (t) show(t);
  }, [show]);

  async function act(body: Record<string, string>) {
    if (!open) return;
    setBusy(true);
    setError("");
    try {
      setOpen(
        await api<Thread>(`/api/admin/support/${open.id}`, {
          method: "POST",
          saved: "أُرسل الرد",
          body: JSON.stringify(body),
        }),
      );
      setReply("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={css.page} aria-labelledby="support-admin-title">
      <h1 id="support-admin-title" className="sr-only">
        رسائل المستخدمين
      </h1>
      {error && (
        <p role="alert" className={forms.error}>
          {error}
        </p>
      )}
      {open ? (
        <div className={css.thread}>
          <button
            type="button"
            className={css.back}
            onClick={() => {
              setOpen(null);
              load();
            }}
          >
            ← كل الرسائل
          </button>
          <div className={css.head}>
            <strong>{open.subject}</strong>
            <span className={css.chip} data-status={open.status}>
              {STATUS[open.status]}
            </span>
          </div>
          <p className={css.who}>
            {open.userName} · <bdi dir="ltr">{open.userPhone}</bdi> ·{" "}
            {TOPIC[open.topic]}
          </p>
          <ol className={css.messages} aria-label="المحادثة">
            {open.messages.map((m) => (
              <li
                key={m.id}
                className={css.message}
                data-from={m.fromAdmin ? "admin" : "member"}
              >
                <span className={css.when}>
                  {m.fromAdmin ? "الإدارة" : open.userName} ·{" "}
                  <time dateTime={m.createdAt}>{when(m.createdAt)}</time>
                </span>
                <p>{m.body}</p>
              </li>
            ))}
          </ol>
          <form
            className={css.reply}
            onSubmit={(e) => {
              e.preventDefault();
              act({ body: reply });
            }}
          >
            <label className={forms.field}>
              ردّ الإدارة (يصل العضو إشعار به)
              <textarea
                rows={4}
                maxLength={3000}
                required
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
            </label>
            <div className={css.actions}>
              <button type="submit" className={forms.button} disabled={busy}>
                إرسال الرد
              </button>
              {open.status !== "closed" ? (
                <button
                  type="button"
                  className={forms.buttonSecondary}
                  disabled={busy}
                  onClick={() => act({ status: "closed" })}
                >
                  إغلاق الرسالة
                </button>
              ) : (
                <button
                  type="button"
                  className={forms.buttonSecondary}
                  disabled={busy}
                  onClick={() => act({ status: "open" })}
                >
                  إعادة فتحها
                </button>
              )}
            </div>
          </form>
        </div>
      ) : (
        <>
          <p className={css.help}>
            رسائل الأعضاء للإدارة من «رسائلي للإدارة». ردّك يصل العضو في
            المحادثة نفسها وبإشعار. رد العضو على رسالة مغلقة يعيدها مفتوحة.
          </p>
          <div className={css.tabs} role="group" aria-label="الحالة">
            {FILTERS.map(([f, label]) => (
              <button
                key={f}
                type="button"
                className={css.tab}
                aria-pressed={status === f}
                onClick={() => setStatus(f)}
              >
                {label}
                {f !== "all" && ` (${counts[f] ?? 0})`}
              </button>
            ))}
          </div>
          <form
            className={css.filters}
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              setAsked(q.trim());
            }}
          >
            <label className={forms.field}>
              النوع
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value as Topic | "all")}
              >
                <option value="all">كل الأنواع</option>
                {(Object.keys(TOPIC) as Topic[]).map((t) => (
                  <option key={t} value={t}>
                    {TOPIC[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className={forms.field}>
              العنوان أو العضو (الاسم أو الجوال)
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
          </form>
          {!rows && !error && <p role="status">جارٍ التحميل…</p>}
          {rows && rows.length === 0 && (
            <p className={forms.notice}>لا رسائل هنا.</p>
          )}
          {rows && rows.length > 0 && (
            <ul className={css.list} aria-label="الرسائل">
              {rows.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className={css.item}
                    data-unread={r.unread > 0}
                    onClick={() => show(r.id)}
                  >
                    <span className={css.head}>
                      <strong>{r.subject}</strong>
                      {r.unread > 0 && (
                        <span className={css.unread}>{r.unread} جديدة</span>
                      )}
                      <span className={css.chip} data-status={r.status}>
                        {STATUS[r.status]}
                      </span>
                    </span>
                    <span className={css.who}>
                      {r.userName} · {TOPIC[r.topic]} · {when(r.updatedAt)}
                    </span>
                    <span className={css.last}>{r.lastBody}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
