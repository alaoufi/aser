"use client";
import { PasswordField } from "./password-field";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FolderTabs } from "./folder-tabs";
import { MyLocationCard } from "@/components/maps/my-location";
import { TypedConfirm } from "./typed-confirm";
import { useTx } from "@/components/site-texts";
import { AccountShell, Guard, Message, api, s, useSession } from "./shared";
import type { SessionUser } from "@/lib/types";
import type { SiteTextKey } from "@/lib/site-texts";

const TABS: { id: string; labelKey: SiteTextKey }[] = [
  { id: "profile", labelKey: "x.account.me.tab.profile" },
  { id: "invite", labelKey: "x.account.me.tab.invite" },
  { id: "password", labelKey: "x.account.me.tab.password" },
  { id: "look", labelKey: "x.account.me.tab.look" },
  { id: "delete", labelKey: "x.account.me.tab.delete" },
];

/**
 * تحويل حساب العميل إلى أسرة منتجة (قرار المالك 2026-11-26): بالحساب نفسه وجواله، وتبقى
 * طلباته واشتراكاته ومحادثاته، ويستطيع بعدها الشراء من الأسر الأخرى كأي عميل.
 */
function BecomeFamily() {
  const { tx, txb } = useTx();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <section
      className={s.card}
      aria-labelledby="become-family-title"
      id="become-family"
    >
      <h2 id="become-family-title">{txb("asCustomer.becomeTitle")}</h2>
      <p className={s.muted}>{tx("asCustomer.becomeBody")}</p>
      <Message error={error} />
      <button
        type="button"
        className={s.button}
        disabled={busy}
        onClick={async () => {
          // من له ملف أسرة سابق (تحوّل إلى عميل) يعود كما كان، ومن لا ملف له يسجّل أسرته.
          setBusy(true);
          setError("");
          try {
            const r = await api<{ register: boolean }>("/api/account/type", {
              method: "POST",
              saved: false,
              body: JSON.stringify({ type: "family" }),
            });
            window.location.assign(r.register ? "/register" : "/dashboard");
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {txb("asCustomer.becomeButton")}
      </button>
    </section>
  );
}

/**
 * العكس (قرار المالك 2026-11-26): الأسرة تحوّل حسابها إلى عميل بعد تأكيد. صفحتها ومنتجاتها تُخفى
 * محفوظةً، وتعود كما كانت إن عادت أسرة.
 */
function BecomeCustomer() {
  const { tx, txb } = useTx();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <section
      className={s.card}
      aria-labelledby="become-customer-title"
      id="become-customer"
    >
      <h2 id="become-customer-title">{txb("asCustomer.toCustomerTitle")}</h2>
      <p className={s.muted}>{tx("asCustomer.toCustomerBody")}</p>
      <Message error={error} />
      {!confirming ? (
        <button
          type="button"
          className={s.buttonSecondary}
          onClick={() => setConfirming(true)}
        >
          {txb("asCustomer.toCustomerButton")}
        </button>
      ) : (
        <TypedConfirm
          word={tx("asCustomer.confirmWord")}
          prompt={tx("asCustomer.typeToConfirm", {
            word: tx("asCustomer.confirmWord"),
          })}
          confirmLabel={txb("asCustomer.toCustomerConfirm")}
          cancelLabel={txb("asCustomer.cancel")}
          busy={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={async () => {
            setBusy(true);
            setError("");
            try {
              await api("/api/account/type", {
                method: "POST",
                saved: "toast.accountType",
                body: JSON.stringify({ type: "customer" }),
              });
              window.location.assign("/me");
            } catch (e) {
              setError((e as Error).message);
              setBusy(false);
            }
          }}
        />
      )}
    </section>
  );
}

/** «معلوماتي»: بيانات الحساب الشخصي (طالب خدمة أو أسرة)، منفصلة عن حساب الإدارة. */
export function MyAccount() {
  const session = useSession();
  const { tx, txb } = useTx();
  const [tab, setTab] = useState("profile");
  // رابط مباشر لتبويب: /me#look
  useEffect(() => {
    const fromHash = () => {
      const id = location.hash.slice(1);
      if (TABS.some((t) => t.id === id)) setTab(id);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  const choose = (id: string) => {
    setTab(id);
    history.replaceState(
      null,
      "",
      id === "profile" ? location.pathname : `#${id}`,
    );
  };
  const [me, setMe] = useState<SessionUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  useEffect(() => setMe(session.user), [session.user]);
  async function save(body: Record<string, unknown>, done: string) {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const r = await api<{ user: SessionUser }>("/api/account/me", {
        method: "PATCH",
        saved: "toast.profileSaved",
        body: JSON.stringify(body),
      });
      setMe(r.user);
      setSuccess(done);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <AccountShell>
      <h1>{txb("x.account.me.title")}</h1>
      <Guard {...session} />
      {me && (
        <>
          <p className={s.muted}>
            {txb("x.account.me.intro")}
            {me.role === "producer"
              ? ` ${txb("x.account.me.introFamily")}`
              : ""}
            .{me.adminAccess && ` ${txb("x.account.me.introAdmin")}`}
          </p>
          <Message error={error} success={success} />
          <FolderTabs
            label={txb("x.account.me.tabsAria")}
            tabs={TABS.map((t) => ({ id: t.id, label: txb(t.labelKey) }))}
            active={tab}
            onSelect={(id) => {
              setError("");
              setSuccess("");
              choose(id);
            }}
          >
            {tab === "invite" && <InviteFriend />}
            {tab === "profile" && (
              <form
                className={`${s.form} ${s.card}`}
                aria-label={txb("x.account.me.profile.title")}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  await save(
                    { name: f.get("name") },
                    txb("x.account.me.profile.saved"),
                  );
                }}
              >
                <h2>{txb("x.account.me.profile.title")}</h2>
                <label className={s.field}>
                  {txb("x.account.me.profile.name")}
                  <input
                    name="name"
                    required
                    minLength={2}
                    maxLength={120}
                    defaultValue={me.name}
                    key={me.name}
                  />
                </label>
                <label className={s.field}>
                  {txb("x.account.me.profile.phone")}
                  <input value={me.phone} dir="ltr" readOnly />
                </label>
                {me.username && (
                  <label className={s.field}>
                    {txb("x.account.me.profile.username")}
                    <input value={me.username} dir="ltr" readOnly />
                  </label>
                )}
                <button className={s.button} disabled={busy}>
                  {txb("x.account.me.profile.save")}
                </button>
              </form>
            )}
            {/* موقع التوصيل المحفوظ (2026-12-13). */}
            {tab === "profile" && (
              <div className={s.card}>
                <MyLocationCard />
              </div>
            )}
            {tab === "profile" &&
              me.role !== "courier" &&
              (me.familyName ? <BecomeCustomer /> : <BecomeFamily />)}
            {tab === "password" && (
              <form
                className={`${s.form} ${s.card}`}
                aria-label={txb("x.account.me.password.title")}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const f = new FormData(form);
                  if (f.get("newPassword") !== f.get("confirm")) {
                    setError(txb("x.account.me.password.mismatch"));
                    return;
                  }
                  if (
                    await save(
                      {
                        currentPassword: f.get("currentPassword"),
                        newPassword: f.get("newPassword"),
                      },
                      txb("x.account.me.password.changed"),
                    )
                  )
                    form.reset();
                }}
              >
                <h2>{txb("x.account.me.password.title")}</h2>
                <PasswordField
                  label={txb("x.account.me.password.current")}
                  name="currentPassword"
                  autoComplete="current-password"
                  required
                />
                <PasswordField
                  label={txb("x.account.me.password.new")}
                  name="newPassword"
                  autoComplete="new-password"
                  required
                  minLength={4}
                />
                <PasswordField
                  label={txb("x.account.me.password.confirm")}
                  name="confirm"
                  autoComplete="new-password"
                  required
                  minLength={4}
                />
                <button className={s.button} disabled={busy}>
                  {txb("x.account.me.password.submit")}
                </button>
              </form>
            )}
            {tab === "look" && <Appearance />}
            {tab === "delete" && (
              <section
                className={s.form}
                aria-label={txb("x.account.me.delete.title")}
              >
                <h2>{txb("x.account.me.delete.title")}</h2>
                <p>{tx("x.account.me.delete.body")}</p>
                <div className={s.actions}>
                  <Link href="/account/delete">
                    {txb("x.account.me.delete.link")}
                  </Link>
                </div>
              </section>
            )}
          </FolderTabs>
        </>
      )}
    </AccountShell>
  );
}

/** «المظهر»: شكل الموقع لهذا الجهاز، يسري فورًا على كل الصفحات. */
function Appearance() {
  const router = useRouter();
  const { tx, txb } = useTx();
  const [current, setCurrent] = useState<string>("");
  useEffect(
    () => setCurrent(document.documentElement.dataset.template ?? "classic"),
    [],
  );
  const pick = (template: "classic" | "najdi" | "modern" | "gate") => {
    document.cookie = `jdatna_template=${template}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setCurrent(template);
    router.refresh();
  };
  return (
    <section className={s.form} aria-label={txb("x.account.me.look.title")}>
      <h2>{txb("x.account.me.look.title")}</h2>
      <p className={s.muted}>{tx("x.account.me.look.body")}</p>
      <fieldset className={s.lookChoices}>
        <legend className="sr-only">{txb("x.account.me.look.legend")}</legend>
        {(
          [
            [
              "classic",
              "x.account.me.look.classic",
              "x.account.me.look.classicHint",
            ],
            ["najdi", "x.account.me.look.najdi", "x.account.me.look.najdiHint"],
            [
              "modern",
              "x.account.me.look.modern",
              "x.account.me.look.modernHint",
            ],
            ["gate", "x.account.me.look.gate", "x.account.me.look.gateHint"],
          ] as const
        ).map(([id, label, hint]) => (
          <button
            key={id}
            type="button"
            className={`${s.lookChoice} ${s[`look_${id}`]}`}
            aria-pressed={current === id}
            onClick={() => pick(id)}
          >
            <span className={s.lookSwatch} aria-hidden="true" />
            <strong>{txb(label)}</strong>
            <small>{tx(hint)}</small>
            {current === id && (
              <span className={s.lookOn}>
                {txb("x.account.me.look.chosen")}
              </span>
            )}
          </button>
        ))}
      </fieldset>
    </section>
  );
}

/**
 * «ادعُ صديقًا» (قرار المالك 2026-11-22): رابط دعوة ثابت للعضو، ورصيده (عدد من سجلوا عن طريقه).
 * يُحسب المسجل بعد تأكيد جواله، بالرابط أو إن كتب رقمك (رقم العضو أو جوالك) في «رقم الدعوة».
 */
function InviteFriend() {
  const [d, setD] = useState<{
    memberNo: number;
    link: string;
    count: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    api<{ memberNo: number; link: string; count: number }>("/api/me/invite")
      .then(setD)
      .catch((e) => setError(e.message));
  }, []);
  // كلمات البطاقة ونص الدعوة من «نصوص الموقع» (طلب المالك 2026-11-26).
  const { tx, txb } = useTx();
  const message = txb("invite.message");
  // «رقم الدعوة» في الرسالة (قرار المالك 2026-11-27): يكتبه الصديق عند التسجيل إن ثبّت تطبيق الآيفون.
  const text = d
    ? `${message}\n${txb("invite.codeLine", { n: d.memberNo })}`
    : message;
  return (
    <section className={`${s.form} ${s.card}`} aria-label={txb("invite.title")}>
      <h2>{txb("invite.title")}</h2>
      <p className={s.muted}>{tx("invite.body")}</p>
      <Message error={error} success={msg} />
      {!d ? (
        !error && <p role="status">{txb("x.account.me.invite.loading")}</p>
      ) : (
        <>
          <p className="invite-number">
            {txb("invite.number")} <strong dir="ltr">{d.memberNo}</strong>
          </p>
          <p className="invite-balance" data-testid="invite-balance">
            {txb("invite.balance")} <strong>{d.count}</strong>{" "}
            {txb(d.count === 1 ? "invite.one" : "invite.many")}
          </p>
          <label className={s.field}>
            {txb("invite.link")}
            <input
              value={d.link}
              dir="ltr"
              readOnly
              onFocus={(e) => e.currentTarget.select()}
            />
          </label>
          <div className={s.actions}>
            <button
              type="button"
              className={s.button}
              onClick={async () => {
                setMsg("");
                if (navigator.share) {
                  try {
                    await navigator.share({
                      title: txb("x.account.me.invite.shareTitle"),
                      text,
                      url: d.link,
                    });
                    return;
                  } catch {
                    /* أُلغيت المشاركة: انسخ بدلها */
                  }
                }
                try {
                  await navigator.clipboard.writeText(`${text} ${d.link}`);
                  setMsg(txb("invite.copied"));
                } catch {
                  setMsg(txb("invite.copyFallback"));
                }
              }}
            >
              {txb("invite.share")}
            </button>
            <a
              className={s.buttonSecondary}
              href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${d.link}`)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {txb("invite.whatsapp")}
            </a>
          </div>
        </>
      )}
    </section>
  );
}
