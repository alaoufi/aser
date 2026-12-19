"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, useSession } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";
import css from "./support.module.css";

/**
 * «رسائلي للإدارة» (المرحلة 2، 2026-12-02): العضو يكتب للإدارة في موضوع، ويتابع الردود في المحادثة
 * نفسها. كل النصوص من «نصوص الموقع». ?t=<الموضوع> يفتح المحادثة (رابط الإشعار).
 */
type Status = "open" | "answered" | "closed";
type Topic = "support" | "complaint" | "suggestion" | "admin";
type Ticket = {
  id: string;
  topic: Topic;
  subject: string;
  status: Status;
  updatedAt: string;
  unread?: number;
};
type Thread = Ticket & {
  messages: {
    id: string;
    fromAdmin: boolean;
    body: string;
    createdAt: string;
  }[];
};
const TOPICS: Topic[] = ["support", "complaint", "suggestion", "admin"];
const when = (at: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Riyadh",
  }).format(new Date(at));

export function SupportMember() {
  const { user, ready } = useSession();
  const { tx, txb } = useTx();
  const [rows, setRows] = useState<Ticket[] | null>(null);
  const [open, setOpen] = useState<Thread | null>(null);
  const [writing, setWriting] = useState(false);
  const [topic, setTopic] = useState<Topic>("support");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(
    () =>
      api<{ rows: Ticket[] }>("/api/support")
        .then((d) => setRows(d.rows))
        .catch((e) => setError((e as Error).message)),
    [],
  );
  const show = useCallback(
    (id: string) =>
      api<Thread>(`/api/support/${id}`)
        .then((t) => {
          setOpen(t);
          setWriting(false);
          setError("");
        })
        .catch((e) => setError((e as Error).message)),
    [],
  );
  useEffect(() => {
    if (!user) return;
    load();
    const t = new URLSearchParams(window.location.search).get("t");
    if (t) show(t);
  }, [user, load, show]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNote("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return null;
  if (!user)
    return (
      <p className={css.note}>
        {tx("support.login")} <Link href="/login">→</Link>
      </p>
    );

  const status = (s: Status) => (
    <span className={css.status} data-status={s}>
      {tx(`support.status.${s}` as SiteTextKey)}
    </span>
  );

  return (
    <section className={css.page} aria-labelledby="support-title">
      <h1 id="support-title">{tx("support.title")}</h1>
      <p className={css.intro}>{tx("support.intro")}</p>
      {error && (
        <p role="alert" className={css.error}>
          {error}
        </p>
      )}
      {note && (
        <p role="status" className={css.note}>
          {note}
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
            ← {txb("support.back")}
          </button>
          <div className={css.threadHead}>
            <strong>{open.subject}</strong>
            <span className={css.topic}>
              {tx(`support.topic.${open.topic}` as SiteTextKey)}
            </span>
            {status(open.status)}
          </div>
          <ol className={css.messages} aria-label={open.subject}>
            {open.messages.map((m) => (
              <li
                key={m.id}
                className={css.message}
                data-from={m.fromAdmin ? "admin" : "me"}
              >
                <span className={css.who}>
                  {m.fromAdmin ? tx("support.admin") : tx("support.you")} ·{" "}
                  <time dateTime={m.createdAt}>{when(m.createdAt)}</time>
                </span>
                <p>{m.body}</p>
              </li>
            ))}
          </ol>
          {open.status === "closed" && (
            <p className={css.note}>{tx("support.closedNote")}</p>
          )}
          <form
            className={css.form}
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                setOpen(
                  await api<Thread>(`/api/support/${open.id}`, {
                    method: "POST",
                    saved: "toast.supportReply",
                    body: JSON.stringify({ body: reply }),
                  }),
                );
                setReply("");
              });
            }}
          >
            <label>
              {tx("support.reply")}
              <textarea
                rows={3}
                maxLength={3000}
                required
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
            </label>
            <button type="submit" className="button" disabled={busy}>
              {busy ? txb("support.sending") : txb("support.replySend")}
            </button>
          </form>
        </div>
      ) : writing ? (
        <form
          className={css.form}
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const t = await api<Thread>("/api/support", {
                method: "POST",
                saved: "toast.supportSent",
                body: JSON.stringify({ topic, subject, body }),
              });
              setSubject("");
              setBody("");
              setOpen(t);
              setWriting(false);
              setNote(tx("support.sent"));
            });
          }}
        >
          <label>
            {tx("support.topic")}
            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value as Topic)}
            >
              {TOPICS.map((t) => (
                <option key={t} value={t}>
                  {txb(`support.topic.${t}` as SiteTextKey)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tx("support.subject")}
            <input
              value={subject}
              minLength={3}
              maxLength={120}
              required
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>
          <label>
            {tx("support.body")}
            <textarea
              rows={5}
              maxLength={3000}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <div className={css.actions}>
            <button type="submit" className="button" disabled={busy}>
              {busy ? txb("support.sending") : txb("support.send")}
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => setWriting(false)}
            >
              {txb("support.back")}
            </button>
          </div>
        </form>
      ) : (
        <>
          <button
            type="button"
            className="button"
            onClick={() => setWriting(true)}
          >
            {txb("support.new")}
          </button>
          {rows && rows.length === 0 && (
            <p className={css.note}>{tx("support.empty")}</p>
          )}
          {rows && rows.length > 0 && (
            <ul className={css.list} aria-label={txb("support.title")}>
              {rows.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className={css.item}
                    onClick={() => show(r.id)}
                  >
                    <span className={css.itemHead}>
                      <strong>{r.subject}</strong>
                      {Boolean(r.unread) && (
                        <span className={css.unread}>{r.unread}</span>
                      )}
                    </span>
                    <span className={css.meta}>
                      {tx(`support.topic.${r.topic}` as SiteTextKey)} ·{" "}
                      {when(r.updatedAt)} {status(r.status)}
                    </span>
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
