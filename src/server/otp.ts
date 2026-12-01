import { randomInt } from "node:crypto";
/**
 * رمز التحقق أربعة أرقام (قرار المالك 2026-12-01، بدل الستة من المراجعة الأمنية 2026-11-24):
 * 10000 احتمال من 0000 إلى 9999. يحميه سقف المحاولات: 5 لكل رمز، وسقف يومي لكل جوال في auth.ts.
 * رمز حساب مراجعة المتاجر الثابت (store-review) أربعة أرقام أيضًا.
 */
export const OTP_LENGTH = 4;
export const otpCodePattern = /^\d{4}$/;
export const createOtp = () => String(randomInt(0, 10000)).padStart(4, "0");
