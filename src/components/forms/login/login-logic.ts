/**
 * حسابات نموذج الدخول والتسجيل بلا واجهة (المرحلة 3 من جودة الكود، 2026-12-09).
 * منفصلة عن المكوّن لتُختبر وحدها.
 */
export type LoginMode = "password" | "signup" | "recover";
export type OtpChannel = "whatsapp" | "sms";

/** صفحة الحساب الافتراضية لكل نوع. */
export function homeFor(role: string) {
  return role === "admin"
    ? "/admin"
    : role === "producer"
      ? "/dashboard"
      : role === "courier"
        ? "/courier"
        : "/orders";
}

/** رقم من خارج المملكة (يبدأ بـ + أو 00 وليس 966). */
export const isIntlPhone = (phone: string) => /^\s*(\+|00)(?!966)/.test(phone);

/** يبدو اسم الدخول رقم جوال (لاستعادة كلمة المرور مباشرة عند تجاوز الحد). */
export const looksLikePhone = (id: string) => /^[+0-9٠-٩۰-۹\s-]{9,}$/.test(id);

/**
 * قناة رمز التحقق (طلب المالك 2026-12-08): واتساب إن كان مفعّلًا واختاره العضو أو كان رقمه
 * من خارج المملكة، وإلا رسالة نصية.
 */
export function otpChannelFor(
  phone: string,
  whatsappOn: boolean,
  chosen: OtpChannel,
): OtpChannel {
  return whatsappOn && (isIntlPhone(phone) || chosen === "whatsapp")
    ? "whatsapp"
    : "sms";
}

export const otpPurpose = (mode: LoginMode) =>
  mode === "signup" ? "signup" : "reset";

/** التسجيل بنية «أسرة» أو «مندوب» يكمل إلى صفحته (لحساب عميل جديد فقط). */
export function signupIntentPage(
  user: { role: string },
  mode: LoginMode,
  intent: string,
) {
  if (mode !== "signup" || user.role !== "customer") return null;
  return intent === "family"
    ? "/register"
    : intent === "courier"
      ? "/courier"
      : null;
}

/** صفحة الحساب، أو ما طلبه الخادم إن طابقها. */
export function accountPage(user: { role: string }, next?: string) {
  const home = homeFor(user.role);
  return next === home ? next : home;
}

/** عناوين نموذج الدخول الأصلية؛ المكوّن يمرّر المعدَّل من «نصوص الموقع». */
export const LOGIN_TITLES = {
  verified: "إعداد بيانات الدخول",
  password: "الدخول إلى أكلات جدتنا",
  signup: "حساب جديد في أكلات جدتنا",
  recover: "نسيت كلمة المرور",
};

export function loginTitle(
  mode: LoginMode,
  verified: boolean,
  titles: typeof LOGIN_TITLES = LOGIN_TITLES,
) {
  return verified ? titles.verified : titles[mode];
}

/** رقم الدعوة من ملف تعريف الارتباط (رابط jdtna.sa/r/رقم العضو). */
export const inviteFromCookie = (cookie: string) =>
  /(?:^|;\s*)jdatna_ref=(\d{1,7})/.exec(cookie)?.[1] ?? "";
