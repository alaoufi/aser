"use client";
import { askConfirm } from "@/components/public/confirm-host";
import { telHref, whatsappHref } from "@/lib/phone-links";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AccountShell,
  MemberNo,
  Guard,
  Message,
  api,
  isFamilyAccount,
  s,
  useSession,
} from "./shared";
import { ChatButton } from "./chat";
import { T, useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";

/**
 * «دليلي»: دفتر جهات خاص بصاحبه (قرار المالك 2026-11-22). العميل يحفظ الأسر والمندوبين،
 * والأسرة عملاءها ومندوبيها، وكلٌّ يضيف جهة يدويًا أو من جهات جواله (أندرويد Chrome).
 * يظهر من بيانات تواصل الجهة ما تسمح به فقط، وما أضافه صاحب الدليل بنفسه.
 */
type Entry = {
  id: string;
  kind: "family" | "courier" | "customer" | "contact";
  name: string;
  memberNo: number | null;
  slug: string | null;
  city: string | null;
  phone: string | null;
  whatsapp: string | null;
  ownPhone: string | null;
  ownWhatsapp: string | null;
  note: string;
};
type ContactsApi = {
  select: (
    props: string[],
    opts: { multiple: boolean },
  ) => Promise<{ name?: string[]; tel?: string[] }[]>;
};

const KINDS: { kind: Entry["kind"]; labelKey: SiteTextKey }[] = [
  { kind: "family", labelKey: "x.courier.directory.kind.family" },
  { kind: "customer", labelKey: "x.courier.directory.kind.customer" },
  { kind: "courier", labelKey: "x.courier.directory.kind.courier" },
  { kind: "contact", labelKey: "x.courier.directory.kind.contact" },
];

export function Directory() {
  const { tx, txb } = useTx();
  const session = useSession();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const load = () =>
    api<{ entries: Entry[] }>("/api/directory")
      .then((d) => setEntries(d.entries))
      .catch((e) => setError(e.message));
  useEffect(() => {
    if (session.user) load();
    setPicker(typeof navigator !== "undefined" && "contacts" in navigator);
  }, [session.user]);

  async function run(fn: () => Promise<unknown>, done: string) {
    setError("");
    setSuccess("");
    try {
      await fn();
      // نص فارغ: الدالة كتبت رسالتها بنفسها (مثل عدد ما استُورد)، فلا تُمحى.
      if (done) setSuccess(done);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function fromPhone() {
    const contacts = (navigator as unknown as { contacts: ContactsApi })
      .contacts;
    let picked: { name?: string[]; tel?: string[] }[] = [];
    try {
      picked = await contacts.select(["name", "tel"], { multiple: true });
    } catch {
      return;
    }
    const all = picked
      .filter((c) => c.tel?.[0])
      .map((c) => ({ name: c.name?.[0] ?? "", phone: c.tel?.[0] ?? "" }));
    const list = all.slice(0, 50);
    if (!list.length) return;
    await run(async () => {
      const r = await api<{ added: number; skipped: number; full?: number }>(
        "/api/directory/contacts",
        {
          method: "POST",
          saved: "toast.contactsAdded",
          body: JSON.stringify({ contacts: list }),
        },
      );
      // ما زاد على 50 في المرة، أو على سعة الدليل (500)، يُذكر عدده.
      const over = all.length - list.length + (r.full ?? 0);
      setSuccess(
        `${txb("x.courier.directory.import.added", { added: r.added })}${r.skipped ? txb("x.courier.directory.import.skipped", { skipped: r.skipped }) : ""}${over ? txb("x.courier.directory.import.over", { over }) : ""}.`,
      );
    }, "");
  }

  const family = isFamilyAccount(session.user);
  const shown = KINDS.filter((k) => k.kind !== "customer" || family);
  return (
    <AccountShell>
      <Guard {...session} />
      {session.user && (
        <section aria-labelledby="directory-title" className="directory">
          <h1 id="directory-title">
            <T k="x.courier.directory.title" />
          </h1>
          <p className={s.muted}>
            {family
              ? tx("x.courier.directory.introFamily")
              : tx("x.courier.directory.introCustomer")}
          </p>
          <Message error={error} success={success} />
          <div className="directory-actions">
            <button
              type="button"
              className={s.button}
              onClick={() => setAdding((a) => !a)}
            >
              {txb("x.courier.directory.addManual")}
            </button>
            {picker && (
              <button
                type="button"
                className={s.buttonSecondary}
                onClick={fromPhone}
              >
                {txb("x.courier.directory.fromPhone")}
              </button>
            )}
          </div>
          {adding && (
            <ContactForm
              onCancel={() => setAdding(false)}
              onSave={(v) =>
                run(async () => {
                  await api("/api/directory", {
                    method: "POST",
                    saved: txb("x.courier.directory.toastAdded"),
                    body: JSON.stringify({ contact: v }),
                  });
                  setAdding(false);
                }, txb("x.courier.directory.added"))
              }
            />
          )}
          {!entries ? (
            <p role="status">
              <T k="x.courier.loading" />
            </p>
          ) : !entries.length ? (
            <p className={s.notice}>
              <T k="x.courier.directory.empty" />
            </p>
          ) : (
            shown.map((k) => {
              const list = entries.filter((e) => e.kind === k.kind);
              if (!list.length) return null;
              return (
                <section
                  key={k.kind}
                  aria-label={txb(k.labelKey)}
                  className="directory-group"
                >
                  <h2>
                    {txb(k.labelKey)} <small>({list.length})</small>
                  </h2>
                  <ul className="directory-list">
                    {list.map((e) => {
                      const phone = e.ownPhone || e.phone;
                      const wa = e.ownWhatsapp || e.whatsapp;
                      return (
                        <li key={e.id} className={`${s.card} directory-card`}>
                          <div className="directory-head">
                            <MemberNo no={e.memberNo} />
                            <strong>
                              {e.slug ? (
                                <Link href={`/producers/${e.slug}`}>
                                  {e.name}
                                </Link>
                              ) : (
                                e.name
                              )}
                            </strong>
                            {e.city && <small>{e.city}</small>}
                          </div>
                          {e.note && <p className={s.muted}>{e.note}</p>}
                          <div className="directory-contact">
                            {phone && (
                              <a
                                className={s.buttonSecondary}
                                href={telHref(phone) ?? undefined}
                              >
                                {txb("x.courier.call")}
                              </a>
                            )}
                            {wa && whatsappHref(wa) && (
                              <a
                                className={s.buttonSecondary}
                                href={whatsappHref(wa) ?? undefined}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {txb("x.courier.whatsapp")}
                              </a>
                            )}
                            {e.kind === "family" && e.slug && (
                              <ChatButton producerSlug={e.slug} />
                            )}
                            {!phone && !wa && e.kind !== "family" && (
                              <small className={s.muted}>
                                <T k="x.courier.directory.noNumber" />
                              </small>
                            )}
                          </div>
                          <div className="directory-tools">
                            <button
                              type="button"
                              className="text-link"
                              onClick={() =>
                                setEditing(editing === e.id ? null : e.id)
                              }
                            >
                              {editing === e.id
                                ? txb("x.courier.directory.closeEdit")
                                : txb("x.courier.directory.edit")}
                            </button>
                            <button
                              type="button"
                              className="text-link"
                              onClick={async () =>
                                (await askConfirm(
                                  txb("x.courier.directory.deleteConfirm", {
                                    name: e.name,
                                  }),
                                  { danger: true },
                                )) &&
                                run(
                                  () =>
                                    api(`/api/directory/${e.id}`, {
                                      method: "DELETE",
                                      saved: txb(
                                        "x.courier.directory.toastDeleted",
                                      ),
                                    }),
                                  txb("x.courier.directory.deleted"),
                                )
                              }
                            >
                              {txb("x.courier.directory.delete")}
                            </button>
                          </div>
                          {editing === e.id && (
                            <ContactForm
                              entry={e}
                              onCancel={() => setEditing(null)}
                              onSave={(v) =>
                                run(async () => {
                                  await api(`/api/directory/${e.id}`, {
                                    method: "PATCH",
                                    saved: txb(
                                      "x.courier.directory.toastSaved",
                                    ),
                                    body: JSON.stringify(v),
                                  });
                                  setEditing(null);
                                }, txb("x.courier.directory.saved"))
                              }
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })
          )}
        </section>
      )}
    </AccountShell>
  );
}

function ContactForm({
  entry,
  onSave,
  onCancel,
}: {
  entry?: Entry;
  onSave: (v: {
    name?: string;
    phone: string;
    whatsapp: string;
    note: string;
  }) => Promise<unknown> | void;
  onCancel: () => void;
}) {
  const { txb } = useTx();
  const manual = !entry || entry.kind === "contact";
  // الزر معطّل أثناء الحفظ: ضغطتان سريعتان لا تضيفان الجهة مرتين.
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={`${s.form} directory-form`}
      onSubmit={async (ev) => {
        ev.preventDefault();
        if (busy) return;
        const f = new FormData(ev.currentTarget);
        setBusy(true);
        try {
          await onSave({
            ...(manual ? { name: String(f.get("name") ?? "") } : {}),
            phone: String(f.get("phone") ?? ""),
            whatsapp: String(f.get("whatsapp") ?? ""),
            note: String(f.get("note") ?? ""),
          });
        } finally {
          setBusy(false);
        }
      }}
    >
      {manual && (
        <label className={s.field}>
          <span>{txb("x.courier.directory.form.name")}</span>
          <input
            name="name"
            required
            maxLength={120}
            defaultValue={entry?.name ?? ""}
          />
        </label>
      )}
      <label className={s.field}>
        <span>{txb("x.courier.directory.form.phone")}</span>
        <input
          name="phone"
          inputMode="tel"
          dir="ltr"
          maxLength={30}
          defaultValue={entry?.ownPhone ?? ""}
          placeholder="05xxxxxxxx"
        />
      </label>
      <label className={s.field}>
        <span>{txb("x.courier.whatsapp")}</span>
        <input
          name="whatsapp"
          inputMode="tel"
          dir="ltr"
          maxLength={30}
          defaultValue={entry?.ownWhatsapp ?? ""}
          placeholder="05xxxxxxxx"
        />
      </label>
      <label className={s.field}>
        <span>{txb("x.courier.directory.form.note")}</span>
        <input name="note" maxLength={300} defaultValue={entry?.note ?? ""} />
      </label>
      <div className={s.actions}>
        <button type="submit" className={s.button} disabled={busy}>
          {entry
            ? txb("x.courier.directory.form.save")
            : txb("x.courier.directory.form.add")}
        </button>
        <button type="button" className={s.buttonSecondary} onClick={onCancel}>
          {txb("x.courier.directory.form.cancel")}
        </button>
      </div>
    </form>
  );
}

/** «أضف إلى دليلي» في صفحة الأسرة، وصفحة المندوبين، وطلبات الأسرة (لعملائها). */
export function DirectoryButton({
  target,
}: {
  target: { producer: string } | { courier: string } | { customer: string };
}) {
  const { txb } = useTx();
  const { user } = useSession();
  const [saved, setSaved] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const query = new URLSearchParams(
    target as Record<string, string>,
  ).toString();
  useEffect(() => {
    if (!user) return;
    api<{ id: string | null }>(`/api/directory?${query}`)
      .then((d) => setSaved(Boolean(d.id)))
      .catch(() => setSaved(false));
  }, [user, query]);
  if (!user || saved === null) return null;
  if (saved)
    return (
      <Link href="/directory" className="button secondary directory-saved">
        {txb("x.courier.directory.button.saved")}
      </Link>
    );
  return (
    <>
      <button
        type="button"
        className="button secondary"
        onClick={async () => {
          setError("");
          try {
            await api("/api/directory", {
              method: "POST",
              saved: txb("x.courier.directory.button.toastAdded"),
              body: JSON.stringify(target),
            });
            setSaved(true);
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        {txb("x.courier.directory.button.add")}
      </button>
      {error && (
        <small role="alert" className="directory-error">
          {error}
        </small>
      )}
    </>
  );
}
