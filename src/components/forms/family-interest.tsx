"use client";
import { useEffect, useState } from "react";
import { AccountShell, Guard, Message, api, s, useSession } from "./shared";
import v from "./family-fans.module.css";
import { useTx } from "@/components/site-texts";
import { siteDate } from "@/lib/site-dates";

/**
 * لوحة الأسرة ← «قائمة المهتمين» (طلب المالك 2026-12-18): المنضمون والمدعوون ومن تعامل مع الأسرة (بزر دعوة)،
 * ونموذج رسالة للقائمة (منتج جديد أو عرض) بحد يومي، والرسائل السابقة.
 */
type Person = { id: string; name: string; at?: string };
type Data = {
  family: string;
  members: Person[];
  invited: Person[];
  contacts: Person[];
  sent: {
    id: string;
    title: string;
    body: string;
    recipients: number;
    createdAt: string;
    product: string | null;
  }[];
  products: { id: string; name: string }[];
  remaining: number;
  perDay: number;
  delivered?: number;
};

function FamilyInterest() {
  const { tx: rawTx, txb: rawTxb } = useTx();
  // اسم القائمة نص واحد في «نصوص الموقع» يحل محل {list} في كل نصوصها (طلب المالك 2026-12-18).
  const listName = rawTxb("interest.name");
  const txb: typeof rawTxb = (k, vars) =>
    rawTxb(k, { list: listName, ...vars });
  const tx: typeof rawTx = (k, vars) => rawTx(k, { list: listName, ...vars });
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [product, setProduct] = useState("");
  useEffect(() => {
    api<Data>("/api/producer/interest")
      .then(setData)
      .catch((e) => setError((e as Error).message));
  }, []);
  const name = (p: Person) => p.name || txb("x.familyProfile.interest.noName");
  async function invite(id: string) {
    setBusy(true);
    setError("");
    try {
      setData(
        await api<Data>("/api/producer/interest", {
          method: "POST",
          saved: "toast.interestInvited",
          body: JSON.stringify({ user: id }),
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setDone("");
    try {
      const r = await api<Data>("/api/producer/interest", {
        method: "PUT",
        saved: "toast.interestSent",
        body: JSON.stringify({ title, body, product: product || null }),
      });
      setData(r);
      setDone(
        txb("x.familyProfile.interest.delivered", { n: r.delivered ?? 0 }),
      );
      setTitle("");
      setBody("");
      setProduct("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const list = (people: Person[], action?: (p: Person) => React.ReactNode) =>
    people.length ? (
      <ul className={v.list}>
        {people.map((p) => (
          <li key={p.id}>
            <strong>{name(p)}</strong>
            {p.at && <time dateTime={p.at}>{siteDate(p.at)}</time>}
            {action?.(p)}
          </li>
        ))}
      </ul>
    ) : (
      <p className={s.muted}>{tx("x.familyProfile.interest.none")}</p>
    );
  return (
    <>
      <p className={s.muted}>{tx("x.familyProfile.interest.intro")}</p>
      <Message error={error} />
      {done && (
        <p className={s.notice} role="status">
          {done}
        </p>
      )}
      {!data && !error && (
        <p role="status">{txb("x.familyProfile.interest.loading")}</p>
      )}
      {data && (
        <>
          <form
            className={v.notify}
            onSubmit={send}
            aria-label={txb("x.familyProfile.interest.compose")}
          >
            <strong>{txb("x.familyProfile.interest.compose")}</strong>
            <span className={s.muted}>
              {txb("x.familyProfile.interest.remaining", {
                n: data.remaining,
                limit: data.perDay,
              })}
            </span>
            <label className={v.field}>
              {txb("x.familyProfile.interest.titleLabel")}
              <input
                value={title}
                maxLength={120}
                required
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className={v.field}>
              {txb("x.familyProfile.interest.bodyLabel")}
              <textarea
                value={body}
                maxLength={1000}
                rows={5}
                required
                onChange={(e) => setBody(e.target.value)}
              />
            </label>
            <label className={v.field}>
              {txb("x.familyProfile.interest.productLabel")}
              <select
                value={product}
                onChange={(e) => setProduct(e.target.value)}
              >
                <option value="">
                  {txb("x.familyProfile.interest.productNone")}
                </option>
                {data.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="button"
              disabled={
                busy ||
                !data.members.length ||
                !data.remaining ||
                !title.trim() ||
                !body.trim()
              }
            >
              {txb("x.familyProfile.interest.send", {
                n: data.members.length,
              })}
            </button>
          </form>
          <section className={v.group} aria-labelledby="interest-members">
            <h2 id="interest-members">
              {txb("x.familyProfile.interest.members", {
                n: data.members.length,
              })}
            </h2>
            {list(data.members)}
          </section>
          <section className={v.group} aria-labelledby="interest-invited">
            <h2 id="interest-invited">
              {txb("x.familyProfile.interest.invited", {
                n: data.invited.length,
              })}
            </h2>
            {list(data.invited)}
          </section>
          <section className={v.group} aria-labelledby="interest-contacts">
            <h2 id="interest-contacts">
              {txb("x.familyProfile.interest.contacts", {
                n: data.contacts.length,
              })}
            </h2>
            {list(data.contacts, (p) => (
              <button
                type="button"
                className="button light"
                disabled={busy}
                onClick={() => invite(p.id)}
                aria-label={`${txb("x.familyProfile.interest.invite")} ${name(p)}`}
              >
                {txb("x.familyProfile.interest.invite")}
              </button>
            ))}
          </section>
          {data.sent.length > 0 && (
            <section className={v.group} aria-labelledby="interest-sent">
              <h2 id="interest-sent">
                {txb("x.familyProfile.interest.history")}
              </h2>
              <ul className={v.list}>
                {data.sent.map((m) => (
                  <li key={m.id}>
                    <strong>{m.title}</strong>
                    <time dateTime={m.createdAt}>
                      {txb("x.familyProfile.interest.historyLine", {
                        n: m.recipients,
                        date: siteDate(m.createdAt),
                      })}
                    </time>
                    <span style={{ flexBasis: "100%", whiteSpace: "pre-wrap" }}>
                      {m.body}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}

export function FamilyInterestPage() {
  const session = useSession();
  const { txb } = useTx();
  return (
    <AccountShell>
      <h1>
        {txb("x.familyProfile.interest.title", { list: txb("interest.name") })}
      </h1>
      <Guard {...session} />
      {session.user && <FamilyInterest />}
    </AccountShell>
  );
}
