import { api, json } from "@/server/http";
import { whatsappOtpEnabled } from "@/server/whatsapp";
export const dynamic = "force-dynamic";
/** قنوات رمز التحقق المتاحة للعضو: واتساب يظهر بعد ضبطه وتفعيله فقط. */
export const GET = api(async () =>
  json({ whatsapp: await whatsappOtpEnabled().catch(() => false) }),
);
