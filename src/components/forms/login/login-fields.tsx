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
  const { tx, txb } = useSiteTexts();
  return (
    <>
      <label className={s.field}>
        {txb("x.account.login.usernameOptional")}
        <input
          name="username"
          aria-label={txb("x.account.login.usernameOptional")}
          dir="ltr"
          autoComplete="username"
          minLength={3}
          maxLength={40}
          value={username}
          disabled={clearUsername}
          onChange={(e) => onUsername(e.target.value)}
        />
        <small>{tx("x.account.login.usernameHint")}</small>
      </label>
      {hadUsername && (
        <div className={s.checks}>
          <label>
            <input
              type="checkbox"
              checked={clearUsername}
              onChange={(e) => onClearUsername(e.target.checked)}
            />
            {txb("x.account.login.clearUsername")}
          </label>
        </div>
      )}
      <PasswordField
        label={txb("x.account.login.newPassword")}
        name="password"
        autoComplete="new-password"
        minLength={4}
        required
        hint={tx("x.account.login.newPasswordHint")}
      />
      <PasswordField
        label={txb("x.account.login.confirmPassword")}
        name="confirmPassword"
        autoComplete="new-password"
        minLength={4}
        required
      />
      <button className={s.button} disabled={busy}>
        {txb("x.account.login.saveCredentials")}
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
  const { tx, txb } = useSiteTexts();
  return (
    <>
      <p className={s.notice} role="status">
        {tx("x.account.login.adminNotice")}
      </p>
      <label className={s.field}>
        {txb("x.account.login.adminCode")}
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
        {busy
          ? txb("x.account.login.adminChecking")
          : txb("x.account.login.adminConfirm")}
      </button>
      <button type="button" className={s.button} onClick={onBack}>
        {txb("x.account.login.adminBack")}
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
  const { txb } = useSiteTexts();
  return (
    <>
      <label className={s.field}>
        {txb("x.account.login.identifier")}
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
        label={txb("x.account.login.password")}
        name="password"
        autoComplete="current-password"
        required
      />
      <button className={s.button} disabled={busy || !ready}>
        {busy ? txb("x.account.login.entering") : txb("x.account.login.enter")}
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
          {txb("x.account.login.invite")}
          <input
            name="invite"
            key={invited}
            defaultValue={invited}
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            placeholder={txb("x.account.login.invitePlaceholder")}
            maxLength={30}
          />
        </label>
      )}
      <label className={s.field}>
        {txb("x.account.login.phone")}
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
            label={txb("x.account.login.password")}
            name="password"
            autoComplete="new-password"
            minLength={4}
            required
            hint={tx("signup.passwordHint")}
          />
          <PasswordField
            label={txb("x.account.login.confirmPassword")}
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
          {tx(`otp.sent.${sentBy}`)}
        </p>
      )}
      {challenge && (
        <label className={s.field}>
          {txb("x.account.login.code")}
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
          ? txb("x.account.login.continuing")
          : challenge
            ? txb("x.account.login.verify")
            : txb("x.account.login.sendCode")}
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
              ? txb("x.account.login.resendIn", { n: resendIn })
              : txb("x.account.login.resend")}
          </button>
          <button
            type="button"
            className={s.button}
            disabled={busy}
            onClick={onChangeNumber}
          >
            {txb("x.account.login.changeNumber")}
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
  const { txb } = useSiteTexts();
  const options = [
    ["password", "x.account.login.modePassword"],
    ["signup", "x.account.login.modeSignup"],
    ["recover", "x.account.login.modeRecover"],
  ] as const;
  return (
    <div className={s.actions} style={{ marginTop: 20 }}>
      {options
        .filter(([m]) => m !== mode)
        .map(([m, labelKey]) => (
          <button
            key={m}
            type="button"
            className={s.button}
            disabled={busy}
            onClick={() => onSwitch(m)}
          >
            {txb(labelKey)}
          </button>
        ))}
    </div>
  );
}
