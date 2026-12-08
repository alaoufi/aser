import { z } from "zod";
import { toAsciiDigits } from "../lib/digits";
import { randomInt } from "node:crypto";
/**
 * رمز التحقق أربعة أرقام (قرار المالك 2026-12-01، بدل الستة من المراجعة الأمنية 2026-11-24):
 * 10000 احتمال من 0000 إلى 9999. يحميه سقف المحاولات: 5 لكل رمز، وسقف يومي لكل جوال في auth.ts.
 * رمز حساب مراجعة المتاجر الثابت (store-review) أربعة أرقام أيضًا.
 */
export const OTP_LENGTH = 4;
/** عدد الأرقام من «الإعدادات» (otp.length، من 4 إلى 8، 2026-12-01)؛ الإدخال يقبل أي طول بينها. */
export const otpCodePattern = /^\d{4,8}$/;
export const createOtp = (length = OTP_LENGTH) =>
  String(randomInt(0, 10 ** length)).padStart(length, "0");

/** خانة الرمز في طلبات التحقق: بالأرقام العربية (١٢٣٤) أو اللاتينية، بعدد الأرقام المسموح. */
export const otpCodeSchema = z
  .string()
  .transform((v) => toAsciiDigits(v.trim()))
  .pipe(z.string().regex(otpCodePattern));
