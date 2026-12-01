import { api, json } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import { HttpError } from "@/server/security";
import { checkSmsHealth } from "@/server/sms-account";
import { smsHealthStatus } from "@/server/sms-health";
/** مؤشر الربط مع مقدّم الرسائل، وجدول الانقطاعات بمدتها (للمدير العام). */
export const GET = api(async (request) =>
  json(await smsHealthStatus(await requireUser(request))),
);
/** «افحص الربط الآن»: استعلام بلا رسالة، 20 في الساعة. */
export const POST = api(async (request) => {
  const user = await requireUser(request);
  if (user.role !== "admin")
    throw new HttpError(403, "حساب الرسائل النصية للمدير العام فقط");
  await rateLimit("sms-check:" + user.id, 20, 3600);
  return json({
    check: await checkSmsHealth(),
    ...(await smsHealthStatus(user)),
  });
}, true);
