"use client";
import s from "../account.module.css";
import { PasswordField } from "../password-field";
import { useSiteTexts } from "../session";
import { isIntlPhone, type OtpChannel } from "./login-logic";

/** بعد التحقق من الجوال: اسم مستخدم اختياري وكلمة مرور جديدة. */
export function CredentialsFields({
  username,
  onUsername,
  hadUsername,
  clearUsername,
  onClearUsername,
  busy,
}: {
  username: string;
  onUsername: (v: string) => void;
  /** للحساب اسم مستخدم مخصص سابق يمكن إلغاؤه. */
  hadUsername: boolean;
  clearUsername: boolean;
  onClearUsername: (v: boolean) => void;
  busy: boolean;
}) {
  return (
    <>
      <label className={s.field}>
        اسم مستخدم اختياري
        <input
          name="username"
          aria-label="اسم مستخدم اختياري"
          dir="ltr"
          autoComplete="username"
          minLength={3}
          maxLength={40}
          value={username}
          disabled={clearUsername}
          onChange={(e) => onUsername(e.target.value)}
        />
        <small>
          حروف وأرقام ونقطة وشرطة فقط. يمكنك الدخول برقم جوالك دون اسم مخصص.
        </small>
      </label>
      {hadUsername && (
        <div className={s.checks}>
          <label>
            <input
              type="checkbox"
              checked={clearUsername}
              onChange={(e) => onClearUsername(e.target.checked)}
            />
            إلغاء اسم المستخدم المخصص واستخدام الجوال
          </label>
        </div>
      )}
      <PasswordField
        label="كلمة المرور الجديدة"
        name="password"
        autoComplete="new-password"
        minLength={4}
        required
        hint="أربع خانات على الأقل؛ أحرف أو أرقام أو رموز، دون اشتراط خلطها."
      />
      <PasswordField
        label="تأكيد كلمة المرور"
        name="confirmPassword"
        autoComplete="new-password"
        minLength={4}
        required
      />
      <button className={s.button} disabled={busy}>
        حفظ بيانات الدخول
      </button>
    </>
  );
}

/** حساب إدارة: رمز دخول إضافي بعد كلمة المرور. */
export function AdminCodeFields({
  busy,
  onBack,
}: {
  busy: boolean;
  onBack: () => void;
}) {
  return (
    <>
      <p className={s.notice} role="status">
        حساب إدارة: أرسلنا رمز دخول إلى جوالك المسجل. أدخله لإكمال الدخول.
      </p>
      <label className={s.field}>
        رمز دخول الإدارة
        <input
          name="adminCode"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9٠-٩۰-۹]{4,8}"
          minLength={4}
          maxLength={8}
          required
          autoFocus
        />
      </label>
      <button className={s.button} disabled={busy}>
        {busy ? "جارٍ التحقق…" : "تأكيد الدخول"}
      </button>
      <button type="button" className={s.button} onClick={onBack}>
        رجوع
      </button>
    </>
  );
}

/** الدخول باسم المستخدم أو الجوال وكلمة المرور. */
export function PasswordLoginFields({
  busy,
  ready,
}: {
  busy: boolean;
  ready: boolean;
}) {
  return (
    <>
      <label className={s.field}>
        اسم المستخدم أو رقم الجوال
        <input
          name="identifier"
          dir="ltr"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={100}
        />
      </label>
      <PasswordField
        label="كلمة المرور"
        name="password"
        autoComplete="current-password"
        required
      />
      <button className={s.button} disabled={busy || !ready}>
        {busy ? "جارٍ الدخول…" : "دخول"}
      </button>
    </>
  );
}

/**
 * إنشاء حساب واستعادة كلمة المرور: الجوال (والاسم في التسجيل الميسّر، وكلمة المرور في التسجيل)،
 * وقناة الرمز، ثم الرمز وإعادة إرساله.
 */
export function OtpFields({
  signup,
  quick,
  challenge,
  invited,
  phone,
  onPhone,
  quickName,
  onQuickName,
  whatsappOn,
  channel,
  onChannel,
  sentBy,
  resendIn,
  onResend,
  onChangeNumber,
  busy,
  canSend,
}: {
  signup: boolean;
  quick: boolean;
  challenge: string;
  invited: string;
  phone: string;
  onPhone: (v: string) => void;
  quickName: string;
  onQuickName: (v: string) => void;
  whatsappOn: boolean;
  channel: OtpChannel;
  onChannel: (c: OtpChannel) => void;
  sentBy: OtpChannel | "";
  resendIn: number;
  onResend: () => void;
  onChangeNumber: () => void;
  busy: boolean;
  /** الجلسة جاهزة والتسجيل مفتوح. */
  canSend: boolean;
}) {
  const { tx, txb } = useSiteTexts();
  return (
    <>
      {signup && challenge && (
        <label className={s.field}>
          رقم الدعوة (اختياري)
          <input
            name="invite"
            key={invited}
            defaultValue={invited}
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            placeholder="رقم العضو الذي دعاك أو جواله"
            maxLength={30}
          />
        </label>
      )}
      <label className={s.field}>
        رقم الجوال
        <input
          type="tel"
          dir="ltr"
          autoComplete="tel"
          placeholder="05xxxxxxxx"
          maxLength={30}
          value={phone}
          onChange={(e) => onPhone(e.target.value)}
          required
          disabled={!!challenge}
        />
      </label>
      {signup && !challenge && quick && (
        <label className={s.field}>
          {txb("order.signupName")}
          <input
            name="signupName"
            autoComplete="name"
            minLength={2}
            maxLength={120}
            required
            value={quickName}
            onChange={(e) => onQuickName(e.target.value)}
          />
        </label>
      )}
      {signup && !challenge && (
        <>
          <PasswordField
            label="كلمة المرور"
            name="password"
            autoComplete="new-password"
            minLength={4}
            required
            hint={tx("signup.passwordHint")}
          />
          <PasswordField
            label="تأكيد كلمة المرور"
            name="confirmPassword"
            autoComplete="new-password"
            minLength={4}
            required
          />
        </>
      )}
      {!challenge && whatsappOn && (
        <fieldset data-testid="otp-channel">
          <legend>{txb("otp.channel.legend")}</legend>
          {isIntlPhone(phone) ? (
            <p className={s.muted}>{tx("otp.channel.intl")}</p>
          ) : (
            <div className={s.checks}>
              {(["whatsapp", "sms"] as const).map((c) => (
                <label key={c}>
                  <input
                    type="radio"
                    name="otpChannel"
                    value={c}
                    checked={channel === c}
                    onChange={() => onChannel(c)}
                  />
                  {txb(`otp.channel.${c}`)}
                </label>
              ))}
            </div>
          )}
        </fieldset>
      )}
      {challenge && sentBy && (
        <p className={s.muted} role="status" data-testid="otp-sent">
          {tx(`otp.sent.${sentBy}`, { phone: phone.trim() })}
        </p>
      )}
      {/* حساب واتساب موحّد لمواقع المالك (قرار المالك 2026-12-09): يُعرَّف باسمه ليطمئن العضو. */}
      {challenge && sentBy === "whatsapp" && tx("otp.whatsappSenderName") && (
        <p className={s.muted} data-testid="otp-sender">
          {tx("otp.whatsappSender", { sender: tx("otp.whatsappSenderName") })}
        </p>
      )}
      {challenge && (
        <label className={s.field}>
          رمز التحقق
          <input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9٠-٩۰-۹]{4,8}"
            minLength={4}
            maxLength={8}
            required
            autoFocus
          />
        </label>
      )}
      <button className={s.button} disabled={busy || !canSend}>
        {busy
          ? "جارٍ المتابعة…"
          : challenge
            ? "تحقق ومتابعة"
            : "أرسل رمز التحقق"}
      </button>
      {challenge && (
        <div className={s.actions}>
          <button
            type="button"
            className={s.buttonSecondary}
            disabled={busy || resendIn > 0}
            onClick={onResend}
          >
            {resendIn > 0
              ? `إعادة إرسال الرمز بعد ${resendIn} ثانية`
              : "إعادة إرسال الرمز"}
          </button>
          <button
            type="button"
            className={s.button}
            disabled={busy}
            onClick={onChangeNumber}
          >
            تغيير الرقم
          </button>
        </div>
      )}
    </>
  );
}

/** الانتقال بين الدخول بكلمة المرور وإنشاء حساب واستعادة كلمة المرور. */
export function ModeSwitch({
  mode,
  busy,
  onSwitch,
}: {
  mode: "password" | "signup" | "recover";
  busy: boolean;
  onSwitch: (m: "password" | "signup" | "recover") => void;
}) {
  const options = [
    ["password", "الدخول بكلمة المرور"],
    ["signup", "إنشاء حساب جديد"],
    ["recover", "نسيت كلمة المرور"],
  ] as const;
  return (
    <div className={s.actions} style={{ marginTop: 20 }}>
      {options
        .filter(([m]) => m !== mode)
        .map(([m, label]) => (
          <button
            key={m}
            type="button"
            className={s.button}
            disabled={busy}
            onClick={() => onSwitch(m)}
          >
            {label}
          </button>
        ))}
    </div>
  );
}
