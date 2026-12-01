import { api, json, jsonBody } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import {
  clearSmsAccount,
  saveSmsAccount,
  smsAccountStatus,
  testSmsAccount,
} from "@/server/sms-account";
/** حساب الرسائل النصية الخاص بالموقع (للمدير العام): الحالة بلا أسرار. */
export const GET = api(async (request) =>
  json(await smsAccountStatus(await requireUser(request))),
);
/** {sender, token?}: حفظ الحساب. المفتاح يُشفَّر ولا يُرجع. */
export const PUT = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 120, 3600);
  return json(await saveSmsAccount(user, await jsonBody(request)));
}, true);
/** الرجوع إلى إعداد الخادم. */
export const DELETE = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 120, 3600);
  return json(await clearSmsAccount(user));
}, true);
/** {phone}: رسالة تجربة، 5 في الساعة. */
export const POST = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("sms-test:" + user.id, 5, 3600);
  return json(await testSmsAccount(user, await jsonBody(request)));
}, true);
