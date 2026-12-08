/**
 * رمز التحقق عبر واتساب (طلب المالك 2026-12-08): WhatsApp Cloud API من Meta مباشرة، بقالب مصادقة `otp_login`
 * (فئة Authentication، بالعربية، بزر «نسخ الرمز»). نص القالب ثابت من Meta، واسم «أكلات جدتنا» يظهر في واجهتنا.
 * الإعداد من متغيرات الخادم فقط: WHATSAPP_TOKEN وWHATSAPP_PHONE_NUMBER_ID وWHATSAPP_TEMPLATE (otp_login)،
 * وWHATSAPP_GRAPH_VERSION اختياري. ولا يظهر الخيار للأعضاء حتى يُفعَّل من «الإعدادات ← الرسائل النصية».
 */
const DEFAULT_VERSION = "v23.0";

export function whatsappConfigured() {
  return Boolean(
    process.env.WHATSAPP_TOKEN &&
    /^\d{5,30}$/.test(process.env.WHATSAPP_PHONE_NUMBER_ID ?? ""),
  );
}

/** متاح للأعضاء: الخادم مضبوط والمفتاح مفعّل في «الإعدادات». */
export async function whatsappOtpEnabled() {
  if (!whatsappConfigured()) return false;
  const { setting } = await import("./admin-settings");
  return Boolean(await setting("otp.whatsapp"));
}

/** جسم رسالة القالب: الرمز في النص وفي زر النسخ (url). الجوال بصيغة E.164 بلا «+». */
export function whatsappOtpPayload(phone: string, code: string) {
  if (!/^\+?[1-9]\d{7,14}$/.test(phone)) throw new Error("Invalid phone");
  if (!/^\d{4,8}$/.test(code)) throw new Error("Invalid OTP format");
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: phone.replace(/^\+/, ""),
    type: "template",
    template: {
      name: process.env.WHATSAPP_TEMPLATE || "otp_login",
      language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "ar" },
      components: [
        { type: "body", parameters: [{ type: "text", text: code }] },
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [{ type: "text", text: code }],
        },
      ],
    },
  };
}

/** يرسل الرمز. يرمي خطأً عامًا عند الفشل (بلا تفاصيل من Meta للمستخدم). */
export async function sendWhatsAppOtp(
  phone: string,
  code: string,
  transport: typeof fetch = fetch,
) {
  if (!whatsappConfigured()) throw new Error("WhatsApp not configured");
  const version = /^v\d{1,3}\.\d$/.test(
    process.env.WHATSAPP_GRAPH_VERSION ?? "",
  )
    ? process.env.WHATSAPP_GRAPH_VERSION
    : DEFAULT_VERSION;
  const response = await transport(
    `https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(whatsappOtpPayload(phone, code)),
      signal: AbortSignal.timeout(15_000),
    },
  );
  const data = (await response.json().catch(() => null)) as {
    messages?: { id: string }[];
    error?: { code?: number; message?: string };
  } | null;
  if (!response.ok || !data?.messages?.[0]?.id)
    throw new Error(
      `WhatsApp send failed: ${response.status} ${data?.error?.code ?? ""}`.trim(),
    );
  return data.messages[0].id;
}
