import { parsePhoneNumberFromString } from "libphonenumber-js/min";

/** دولة رقم الجوال (رمزها ISO من حرفين)، أو null إن لم تُعرف. السعودية «SA». */
export function phoneCountry(phone: string | null | undefined): string | null {
  if (!phone) return null;
  try {
    return parsePhoneNumberFromString(phone)?.country ?? null;
  } catch {
    return null;
  }
}
