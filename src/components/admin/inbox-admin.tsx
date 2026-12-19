"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, s as forms } from "@/components/forms/shared";
import { INBOX_CHANGED } from "./admin-frame";
import css from "./inbox-admin.module.css";
import { DevicePushCard } from "@/components/public/device-push";

/**
 * «صندوق الإشعارات» في الإدارة (طلب المالك 2026-12-05): كل إشعار أُرسل لأعضاء الإدارة، بمصدره ونصه وتاريخه،
 * ومن اطّلع عليه، ومن عالجه ومتى. غير المعالَج بالأعلى ومميّز حتى يُعالَج: بالرد أو القرار من مكانه
 * (يُعلَّم تلقائيًا)، أو بزر «تمت المعالجة». نصوص الإدارة بالعربية في الكود (قرار المالك 2026-11-25).
 */
type Source =
  | "approvals"
  | "support"
  | "moderation"
  | "security"
  | "sms"
  | "suggestions"
  | "reports"
  | "producers"
  | "recipes";
const SOURCE: Record<Source, string> = {
  approvals: "الاعتماد",
  support: "رسائل المستخدمين",
  moderation: "مراقبة المحادثات",
  security: "التقرير الأمني",
  sms: "الرسائل النصية",
  suggestions: "الاقتراحات",
  reports: "البلاغات",
  producers: "الأسر المنتجة",
  recipes: "مكتبة أكلات جدتنا",
};
type Row = {
  id: string;
  source: Source;
  title: string;
  body: string;
  url: string;
  repeats: number;
  createdAt: string;
  updatedAt: string;
  seenAt: string | null;
  seenBy: string | null;
  handledAt: string | null;
  handledBy: string | null;
  handledNote: string;
  archivedAt: string | null;
  archivedBy: string | null;
  direction: "in" | "out";
  actorName: string | null;
  partyName: string | null;
};
const when = (at: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Riyadh",
  }).format(new Date(at));

export function InboxAdmin() {
  const router = useRouter();
  const [status, setStatus] = useState<"all" | "open" | "handled" | "archived">(
    "all",
  );
  const [source, setSource] = useState<Source | "all">("all");
  const [direction, setDirection] = useState<"all" | "in" | "out">("all");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState(0);
  const [closing, setClosing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = (last?: Row) =>
    `/api/admin/inbox?${new URLSearchParams({
      status,
      source,
      direction,
      ...(last
        ? { before: last.updatedAt, beforeOpen: String(!last.handledAt) }
        : {}),
    })}`;
  const load = useCallback(
    () =>
      api<{ rows: Row[]; more: boolean; open: number }>(
        `/api/admin/inbox?${new URLSearchParams({ status, source, direction })}`,
      )
        .then((d) => {
          setRows(d.rows);
          setMore(d.more);
          setOpen(d.open);
        })
        .catch((e) => setError((e as Error).message)),
    [status, source, direction],
  );
  useEffect(() => {
    load();
  }, [load]);
  async function act(
    id: string,
    action: "seen" | "handled" | "reopen" | "archive" | "unarchive",
  ) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/admin/inbox/${id}`, {
        method: "POST",
        saved: "حُدّث الإشعار",
        body: JSON.stringify({
          action,
          note: action === "handled" ? note : "",
        }),
      });
      setClosing(null);
      setNote("");
      await load();
      window.dispatchEvent(new Event(INBOX_CHANGED));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function go(r: Row) {
    // الفتح يسجّل أول من اطّلع، ثم ينتقل لمكان الإشعار.
    if (!r.seenAt)
      await api(`/api/admin/inbox/${r.id}`, {
        method: "POST",
        saved: false,
        body: JSON.stringify({ action: "seen" }),
      }).catch(() => {});
    window.dispatchEvent(new Event(INBOX_CHANGED));
    router.push(r.url);
  }
  async function older() {
    const last = rows?.at(-1);
    if (!last) return;
    try {
      const d = await api<{ rows: Row[]; more: boolean }>(url(last));
      setRows([...(rows ?? []), ...d.rows]);
      setMore(d.more);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <section className={css.page} aria-labelledby="inbox-title">
      <h1 id="inbox-title" className="sr-only">
        صندوق الإشعارات
      </h1>
      <p className={css.help}>
        كل إشعار وصل للإدارة محفوظ هنا بمصدره وتاريخه. ما لم يُعالَج يبقى في
        الأعلى مميّزًا حتى يُعالَج: يُعلَّم تلقائيًا عند الرد أو القرار من
        مكانه، أو بزر «تمت المعالجة». ويظهر من اطّلع عليه ومن عالجه ومتى. وفيه
        الرسائل بين الإدارة والأعضاء والأسر في الاتجاهين: «واردة» للإدارة،
        و«صادرة» من أحد أعضائها بمن أرسلها ولمن. و«أرشفة» تُخفي الإشعار من
        القائمة ويبقى في «المؤرشفة»، ويبقى الإشعار في جرس كل عضو وصله للرجوع
        إليه.
      </p>
      {/* إشعارات جهاز المدير نفسه، والإشعار التجريبي (طلب المالك 2026-12-09). */}
      <DevicePushCard />
      <div className={css.filters}>
        <label className={forms.field}>
          الحالة
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
          >
            <option value="all">الكل (غير المعالَج أولًا)</option>
            <option value="open">بانتظار المعالجة ({open})</option>
            <option value="handled">تمت معالجتها</option>
            <option value="archived">المؤرشفة</option>
          </select>
        </label>
        <label className={forms.field}>
          المصدر
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as typeof source)}
          >
            <option value="all">كل المصادر</option>
            {(Object.keys(SOURCE) as Source[]).map((k) => (
              <option key={k} value={k}>
                {SOURCE[k]}
              </option>
            ))}
          </select>
        </label>
        <label className={forms.field}>
          الاتجاه
          <select
            value={direction}
            onChange={(e) => setDirection(e.target.value as typeof direction)}
          >
            <option value="all">الوارد والصادر</option>
            <option value="in">الوارد للإدارة</option>
            <option value="out">الصادر من الإدارة</option>
          </select>
        </label>
      </div>
      {error && (
        <p role="alert" className={forms.error}>
          {error}
        </p>
      )}
      {rows?.length === 0 && <p className={css.empty}>لا توجد إشعارات هنا.</p>}
      <ul className={css.list} aria-label="الإشعارات">
        {rows?.map((r) => (
          <li
            key={r.id}
            className={css.card}
            data-open={!r.handledAt}
            data-unseen={!r.handledAt && !r.seenAt}
          >
            <div className={css.head}>
              {!r.handledAt && (
                <span className={css.state}>
                  {r.seenAt ? "بانتظار المعالجة" : "جديد"}
                </span>
              )}
              <span className={css.dir} data-dir={r.direction}>
                {r.direction === "out" ? "صادرة" : "واردة"}
              </span>
              <span className={css.chip}>{SOURCE[r.source]}</span>
              <time className={css.muted} dateTime={r.updatedAt}>
                {when(r.updatedAt)}
              </time>
            </div>
            <p className={css.title}>{r.title}</p>
            {r.body && <p className={css.body}>{r.body}</p>}
            {r.repeats > 1 && (
              <p className={css.muted}>
                تكرر {r.repeats} مرات، أولها {when(r.createdAt)}
              </p>
            )}
            {r.direction === "out" ? (
              <p className={css.party}>
                من {r.actorName ?? "عضو محذوف"} إلى {r.partyName ?? "عضو محذوف"}
              </p>
            ) : (
              r.partyName && <p className={css.party}>من {r.partyName}</p>
            )}
            {r.direction === "in" && (
              <p className={css.who}>
                {r.handledAt
                  ? `عالجه ${r.handledBy ?? "النظام"} · ${when(r.handledAt)}${r.handledNote ? ` · ${r.handledNote}` : ""}`
                  : r.seenAt
                    ? `اطّلع عليه ${r.seenBy ?? "عضو محذوف"} · ${when(r.seenAt)}`
                    : "لم يطّلع عليه أحد بعد"}
              </p>
            )}
            {r.archivedAt && (
              <p className={css.who}>
                أرشفه {r.archivedBy ?? "عضو محذوف"} · {when(r.archivedAt)}
              </p>
            )}
            {closing === r.id ? (
              <form
                className={css.close}
                onSubmit={(e) => {
                  e.preventDefault();
                  act(r.id, "handled");
                }}
              >
                <label className={forms.field}>
                  ملاحظة (اختياري): ماذا تم؟
                  <input
                    value={note}
                    maxLength={300}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
                <div className={css.actions}>
                  <button
                    type="submit"
                    className={forms.button}
                    disabled={busy}
                  >
                    حفظ
                  </button>
                  <button
                    type="button"
                    className={forms.buttonSecondary}
                    onClick={() => setClosing(null)}
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            ) : (
              <div className={css.actions}>
                <button
                  type="button"
                  className={forms.buttonSecondary}
                  onClick={() => go(r)}
                >
                  فتح المصدر
                </button>
                {r.direction === "out" ? null : r.handledAt ? (
                  <button
                    type="button"
                    className={forms.buttonSecondary}
                    disabled={busy}
                    onClick={() => act(r.id, "reopen")}
                  >
                    إعادة فتح
                  </button>
                ) : (
                  <button
                    type="button"
                    className={forms.button}
                    onClick={() => {
                      setClosing(r.id);
                      setNote("");
                    }}
                  >
                    تمت المعالجة
                  </button>
                )}
                <button
                  type="button"
                  className={forms.buttonSecondary}
                  disabled={busy}
                  onClick={() =>
                    act(r.id, r.archivedAt ? "unarchive" : "archive")
                  }
                >
                  {r.archivedAt ? "إلغاء الأرشفة" : "أرشفة"}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {more && (
        <button type="button" className={forms.buttonSecondary} onClick={older}>
          أقدم
        </button>
      )}
    </section>
  );
}
