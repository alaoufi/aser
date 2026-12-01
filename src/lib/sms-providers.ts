/**
 * مزوّدو الرسائل النصية وتجهيزاتهم (قرار المالك 2026-12-01: «كل احتياجات مقدمي الخدمة» من الإعدادات).
 * كل مزوّد قالب جاهز يملأ التجهيزات، و«مخصص» لأي شركة أخرى: الإدارة تكتب رابط الواجهة وطريقة المفتاح
 * وصيغة الطلب وأسماء الحقول، بلا تدخل برمجي. يرسلها src/server/sms-account.ts.
 */
export type SmsConfig = {
  provider: string;
  /** رابط الواجهة (https فقط). */
  url: string;
  /** اسم المرسل المعتمد. */
  sender: string;
  /** اسم المستخدم أو الحساب إن طلبه المزوّد (ليس سرًا). */
  user: string;
  /** أين يوضع المفتاح السري. */
  auth: "bearer" | "header" | "body" | "none";
  /** اسم الترويسة أو الحقل الذي يحمل المفتاح (لـ header وbody). */
  authName: string;
  format: "json" | "form";
  toField: string;
  /** الجوال داخل قائمة (مثل تقنيات). */
  toArray: boolean;
  messageField: string;
  senderField: string;
  userField: string;
  /** صيغة الجوال: 9665xxxxxxxx، أو +9665xxxxxxxx، أو 05xxxxxxxx. */
  phone: "intl" | "plus" | "local";
  /** حقل في الرد يدل على النجاح وقيمه المقبولة (مفصولة بفواصل). فارغ: يكفي نجاح HTTP. */
  successField: string;
  successValues: string;
  /** حقول ثابتة إضافية، سطر لكل حقل: الاسم=القيمة. */
  extra: string;
  /**
   * فحص الربط بلا إرسال رسالة (مثل استعلام الرصيد)، بالمفتاح وطريقته نفسها. فارغ: يُرصد من الإرسال الفعلي فقط.
   */
  healthUrl: string;
  healthMethod: "GET" | "POST";
};

const base: Omit<SmsConfig, "provider" | "url"> = {
  sender: "",
  user: "",
  auth: "bearer",
  authName: "",
  format: "json",
  toField: "to",
  toArray: false,
  messageField: "message",
  senderField: "sender",
  userField: "",
  phone: "intl",
  successField: "",
  successValues: "",
  extra: "",
  healthUrl: "",
  healthMethod: "GET",
};

export const SMS_PROVIDERS: { id: string; label: string; preset: SmsConfig }[] =
  [
    {
      id: "taqnyat",
      label: "تقنيات (Taqnyat)",
      preset: {
        ...base,
        provider: "taqnyat",
        url: "https://api.taqnyat.sa/v1/messages",
        toField: "recipients",
        toArray: true,
        messageField: "body",
        senderField: "sender",
        successField: "statusCode",
        successValues: "201",
        healthUrl: "https://api.taqnyat.sa/account/balance",
      },
    },
    {
      id: "unifonic",
      label: "يونيفونك (Unifonic)",
      preset: {
        ...base,
        provider: "unifonic",
        url: "https://el.cloud.unifonic.com/rest/SMS/messages",
        auth: "body",
        authName: "AppSid",
        format: "form",
        toField: "Recipient",
        messageField: "Body",
        senderField: "SenderID",
        successField: "success",
        successValues: "true",
        healthUrl: "https://el.cloud.unifonic.com/rest/Account/GetBalance",
        healthMethod: "POST",
      },
    },
    {
      id: "msegat",
      label: "مسجات (Msegat)",
      preset: {
        ...base,
        provider: "msegat",
        url: "https://www.msegat.com/gw/sendsms.php",
        auth: "body",
        authName: "apiKey",
        toField: "numbers",
        messageField: "msg",
        senderField: "userSender",
        userField: "userName",
        successField: "code",
        successValues: "1,M0000",
        healthUrl: "https://www.msegat.com/gw/Credits.php",
        healthMethod: "POST",
      },
    },
    {
      id: "custom",
      label: "مزوّد آخر (مخصص)",
      preset: { ...base, provider: "custom", url: "" },
    },
  ];

export const presetOf = (provider: string) =>
  (SMS_PROVIDERS.find((p) => p.id === provider) ?? SMS_PROVIDERS[3]).preset;

/** رابط الواجهة آمن: https، بلا اسم مستخدم ولا منفذ غريب، ونطاق عام لا عنوان داخلي. */
export function safeSmsUrl(raw: string) {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      (!u.port || u.port === "443") &&
      host.includes(".") &&
      !/^[\d.]+$/.test(host) &&
      !host.includes(":") &&
      !/(^|\.)(localhost|local|internal|lan|home|corp)$/.test(host)
    );
  } catch {
    return false;
  }
}

/** «الاسم=القيمة» سطرًا سطرًا. */
export function parseExtra(extra: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of extra.split("\n")) {
    const i = line.indexOf("=");
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}
