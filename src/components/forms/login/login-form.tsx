"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { trackVisitStep } from "@/components/public/visit-tracker";
import type { SessionUser } from "@/lib/types";
import s from "../account.module.css";
import { Message } from "../message";
import { api, primeSession, useSession, useSiteTexts } from "../session";
import {
  AdminCodeFields,
  CredentialsFields,
  ModeSwitch,
  OtpFields,
  PasswordLoginFields,
} from "./login-fields";
import {
  accountPage,
  homeFor,
  inviteFromCookie,
  type LoginMode,
  looksLikePhone,
  loginTitle,
  type OtpChannel,
  otpChannelFor,
  otpPurpose,
  signupIntentPage,
} from "./login-logic";
import { LimitDialog } from "./limit-dialog";
import { SignupDone } from "./signup-done";

type WithUsername = SessionUser & { username?: string | null };

/** يرسل رمز التحقق ويعيد رقم التحدي. */
async function sendCode(phone: string, mode: LoginMode, channel: OtpChannel) {
  const d = await api<{ challengeId: string }>("/api/auth/request-otp", {
    method: "POST",
    body: JSON.stringify({ phone, purpose: otpPurpose(mode), channel }),
  });
  return d.challengeId;
}

/**
 * الدخول والتسجيل واستعادة كلمة المرور في نموذج واحد:
 * - الدخول: اسم المستخدم أو الجوال وكلمة المرور، ولحساب الإدارة رمز إضافي.
 * - التسجيل (قرار المالك 2026-11-26): الجوال وكلمة المرور، ثم الرمز، ثم «تم التسجيل».
 * - الاستعادة: الجوال، ثم الرمز، ثم كلمة مرور جديدة واسم مستخدم اختياري.
 * الأجزاء في هذا المجلد: الحسابات (login-logic) والحقول ورسالة تجاوز الحد وشاشة «تم التسجيل».
 */
export function LoginForm({
  register = false,
  onVerified,
  quick,
}: {
  register?: boolean;
  onVerified?: (user: SessionUser) => void;
  /**
   * التسجيل الميسّر من داخل الطلب (قرار المالك 2026-12-08): الاسم والجوال وكلمة المرور ثم الرمز، ويعود للطلب
   * مباشرة بعد التحقق بلا شاشة «تم التسجيل».
   */
  quick?: { name?: string };
}) {
  const session = useSession();
  const { tx, txb } = useSiteTexts();
  const [mode, setMode] = useState<LoginMode>(quick ? "signup" : "password");
  const [quickName, setQuickName] = useState(quick?.name ?? "");
  const [intent, setIntent] = useState("customer");
  const [challenge, setChallenge] = useState("");
  const [adminChallenge, setAdminChallenge] = useState("");
  const [verified, setVerified] = useState<WithUsername | null>(null);
  const [canSetCredentials, setCanSetCredentials] = useState(false);
  const [signupPassword, setSignupPassword] = useState("");
  const [registered, setRegistered] = useState<SessionUser | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [phone, setPhone] = useState("");
  // رمز التحقق عبر واتساب أو رسالة نصية (طلب المالك 2026-12-08). واتساب يظهر بعد تفعيله فقط.
  const [whatsappOn, setWhatsappOn] = useState(false);
  const [channel, setChannel] = useState<OtpChannel>("whatsapp");
  const [sentBy, setSentBy] = useState<OtpChannel | "">("");
  const otpChannel = otpChannelFor(phone, whatsappOn, channel);
  // تُسأل القنوات عند إنشاء الحساب أو الاستعادة فقط، لا لكل زائر لصفحة الدخول.
  const needsOtp = mode === "signup" || mode === "recover";
  const [askedChannels, setAskedChannels] = useState(false);
  useEffect(() => {
    if (!needsOtp || askedChannels) return;
    setAskedChannels(true);
    fetch("/api/auth/otp-channels")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setWhatsappOn(Boolean(d?.whatsapp)))
      .catch(() => {});
  }, [needsOtp, askedChannels]);
  // إعادة إرسال الرمز بعد دقيقة من آخر إرسال.
  const [resendIn, setResendIn] = useState(0);
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);
  // رابط الدعوة (jdtna.sa/r/رقم العضو) يفتح «حساب جديد» مباشرة، ويملأ «رقم الدعوة» برقم من دعاه.
  const [invited, setInvited] = useState("");
  useEffect(() => {
    if (register) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("signup") === "1") {
      setMode("signup");
      trackVisitStep("signup_opened");
    }
    // رابط «سجّل أسرتك» أو «سجّل كمندوب» يكمل إلى صفحته بعد التسجيل.
    const wanted = params.get("intent");
    if (wanted === "family" || wanted === "courier") setIntent(wanted);
    setInvited(inviteFromCookie(document.cookie));
  }, [register]);
  const [username, setUsername] = useState("");
  const [clearUsername, setClearUsername] = useState(false);
  // تجاوز حد محاولات الدخول (قرار المالك 2026-11-25): اسم الدخول المكتوب، لزر «استعادة كلمة المرور».
  const [limited, setLimited] = useState("");

  /** خطوة بانتظار: تمنع الضغط المكرر، وتعرض الخطأ كما يرسله الخادم. */
  async function step(run: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await run();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const resend = () =>
    step(async () => {
      setChallenge(await sendCode(phone, mode, otpChannel));
      setSentBy(otpChannel);
      setResendIn(60);
    });
  /** «لاستعادة كلمة المرور اضغط هنا»: إن كان اسم الدخول جوالًا يُرسل الرمز إليه مباشرة. */
  async function recoverNow() {
    const id = limited.trim();
    switchMode("recover");
    if (!looksLikePhone(id)) return;
    setPhone(id);
    setBusy(true);
    try {
      setChallenge(
        await sendCode(id, "recover", otpChannelFor(id, whatsappOn, channel)),
      );
      setResendIn(60);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function switchMode(next: LoginMode) {
    if (next === "signup") trackVisitStep("signup_opened");
    setMode(next);
    setLimited("");
    setChallenge("");
    setAdminChallenge("");
    setVerified(null);
    setCanSetCredentials(false);
    setError("");
    setUsername("");
    setClearUsername(false);
  }
  function finish(user: SessionUser, next?: string) {
    if (onVerified) {
      onVerified(user);
      return;
    }
    const intentPage = signupIntentPage(user, mode, intent);
    if (intentPage) {
      window.location.assign(intentPage);
      return;
    }
    // الصفحة التالية تعرض الحساب فورًا دون انتظار فحص الجلسة.
    primeSession(user);
    window.location.assign(accountPage(user, next));
  }

  // خطوات النموذج: كل واحدة تقرأ حقولها وتنتقل للتالية.
  type Login = { user: SessionUser; next: string };
  async function saveCredentials(f: FormData) {
    if (!canSetCredentials) throw new Error(txb("x.account.login.reverify"));
    const password = String(f.get("password") ?? "");
    if (password !== f.get("confirmPassword"))
      throw new Error(txb("x.account.login.mismatch"));
    const payload: { password: string; username?: string | null } = {
      password,
    };
    if (clearUsername) payload.username = null;
    else if (username.trim()) payload.username = username.trim();
    const d = await api<Login>("/api/auth/credentials", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    finish(d.user, d.next);
  }
  async function verifyAdminCode(f: FormData) {
    const d = await api<Login>("/api/auth/admin-verify", {
      method: "POST",
      body: JSON.stringify({
        challengeId: adminChallenge,
        code: String(f.get("adminCode") ?? ""),
      }),
    });
    finish(d.user, d.next);
  }
  async function passwordLogin(f: FormData) {
    const d = await api<
      Login & { otpRequired?: boolean; challengeId?: string }
    >("/api/auth/password-login", {
      method: "POST",
      body: JSON.stringify({
        identifier: String(f.get("identifier") ?? "").trim(),
        password: f.get("password"),
      }),
    });
    if (d.otpRequired && d.challengeId) {
      setAdminChallenge(d.challengeId);
      return;
    }
    finish(d.user, d.next);
  }
  async function requestCode(f: FormData) {
    if (mode === "signup") {
      const password = String(f.get("password") ?? "");
      if (password.length < 4) throw new Error(tx("signup.passwordShort"));
      if (password !== f.get("confirmPassword"))
        throw new Error(txb("x.account.login.mismatch"));
      setSignupPassword(password);
    }
    let id: string;
    try {
      id = await sendCode(phone, mode, otpChannel);
    } catch (err) {
      // «مصادر الزوار والمناطق»: أين يتوقف التسجيل (رسالة الخادم بلا الجوال).
      if (mode === "signup")
        trackVisitStep("otp_failed", (err as Error).message);
      throw err;
    }
    if (mode === "signup") trackVisitStep("otp_requested");
    setSentBy(otpChannel);
    setChallenge(id);
    setResendIn(60);
  }
  async function verifyCode(f: FormData) {
    const signup = mode === "signup";
    const invite = String(f.get("invite") ?? "").trim();
    const d = await api<Login & { canSetCredentials: boolean }>(
      "/api/auth/verify-otp",
      {
        method: "POST",
        body: JSON.stringify({
          challengeId: challenge,
          code: f.get("code"),
          purpose: otpPurpose(mode),
          ...(quick && signup && quickName.trim().length >= 2
            ? { name: quickName.trim() }
            : {}),
          ...(signup && invite ? { invite } : {}),
        }),
      },
    );
    if (!d.canSetCredentials)
      throw new Error(txb("x.account.login.noCredentialGrant"));
    if (signup && signupPassword) {
      // كلمة المرور كُتبت في الخطوة الأولى: تُحفظ مباشرة بعد التحقق من الجوال.
      const saved = await api<Login>("/api/auth/credentials", {
        method: "POST",
        body: JSON.stringify({ password: signupPassword }),
      });
      setSignupPassword("");
      trackVisitStep("registered");
      primeSession(saved.user);
      // من الطلب: يعود للطلب مباشرة.
      if (quick && onVerified) {
        onVerified(saved.user);
        return;
      }
      setRegistered(saved.user);
      return;
    }
    setVerified(d.user);
    setCanSetCredentials(d.canSetCredentials === true);
    setUsername((d.user as WithUsername).username ?? "");
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setLimited("");
    const f = new FormData(e.currentTarget);
    try {
      if (verified) await saveCredentials(f);
      else if (mode === "password" && adminChallenge) await verifyAdminCode(f);
      else if (mode === "password") await passwordLogin(f);
      else if (!challenge) await requestCode(f);
      else await verifyCode(f);
    } catch (e) {
      const limit =
        mode === "password" &&
        Boolean((e as { data?: { limit?: boolean } }).data?.limit);
      // رسالة الحد من «نصوص الموقع»، وغيرها كما يرسلها الخادم.
      setError(limit ? txb("login.limitTitle") : (e as Error).message);
      if (limit) setLimited(String(f.get("identifier") ?? ""));
    } finally {
      setBusy(false);
    }
  }

  if (registered)
    return (
      <SignupDone
        user={registered}
        intent={intent}
        register={register}
        onVerified={onVerified}
      />
    );
  if (!session.ready) return <p role="status">{txb("x.account.checking")}</p>;
  if (session.user && !verified)
    return (
      <section className={s.card}>
        <h1>
          {txb("x.account.login.already.title", { name: session.user.name })}
        </h1>
        <p>{tx("x.account.login.already.body")}</p>
        <Link className={s.button} href={homeFor(session.user.role)}>
          {txb("x.account.login.already.go")}
        </Link>
      </section>
    );
  return (
    <section
      className={s.card}
      style={{ minWidth: 0, overflowWrap: "anywhere" }}
    >
      <h1>
        {loginTitle(mode, Boolean(verified), {
          verified: txb("x.account.login.title.verified"),
          password: txb("x.account.login.title.password"),
          signup: txb("x.account.login.title.signup"),
          recover: txb("x.account.login.title.recover"),
        })}
      </h1>
      <p className={s.muted}>
        {verified
          ? tx("x.account.login.intro.verified")
          : mode === "password"
            ? tx("x.account.login.intro.password")
            : mode === "recover"
              ? tx("x.account.login.intro.recover")
              : tx("signup.intro")}
      </p>
      {register && <p className={s.notice}>{tx("signup.familyNote")}</p>}
      <Message error={error || session.error} />
      <LimitDialog open={Boolean(limited)} busy={busy} onRecover={recoverNow} />
      {limited && mode === "password" && (
        <button
          type="button"
          className={s.button}
          style={{ marginBottom: 12 }}
          disabled={busy}
          onClick={recoverNow}
        >
          {txb("login.limitRecover")}
        </button>
      )}
      {mode !== "password" && !verified && session.ready && !session.open && (
        <p role="status" className={s.notice}>
          {tx("x.account.login.closed")}
        </p>
      )}
      <form
        className={s.form}
        onSubmit={submit}
        key={verified ? "credentials" : mode}
      >
        {verified ? (
          <CredentialsFields
            username={username}
            onUsername={setUsername}
            hadUsername={Boolean(verified.username)}
            clearUsername={clearUsername}
            onClearUsername={setClearUsername}
            busy={busy}
          />
        ) : mode === "password" && adminChallenge ? (
          <AdminCodeFields busy={busy} onBack={() => setAdminChallenge("")} />
        ) : mode === "password" ? (
          <PasswordLoginFields busy={busy} ready={session.ready} />
        ) : (
          <OtpFields
            signup={mode === "signup"}
            quick={Boolean(quick)}
            challenge={challenge}
            invited={invited}
            phone={phone}
            onPhone={setPhone}
            quickName={quickName}
            onQuickName={setQuickName}
            whatsappOn={whatsappOn}
            channel={channel}
            onChannel={setChannel}
            sentBy={sentBy}
            resendIn={resendIn}
            onResend={resend}
            onChangeNumber={() => setChallenge("")}
            busy={busy}
            canSend={session.ready && session.open}
          />
        )}
      </form>
      {!verified && (
        <ModeSwitch mode={mode} busy={busy} onSwitch={switchMode} />
      )}
      {verified && (
        <button
          type="button"
          className={s.button}
          style={{ marginTop: 16 }}
          disabled={busy}
          onClick={() => switchMode("recover")}
        >
          {txb("x.account.login.reverifyButton")}
        </button>
      )}
    </section>
  );
}
