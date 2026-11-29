import { api, json, jsonBody } from "@/server/http";
import { requireUser, rateLimit } from "@/server/auth";
import { answerReceipt, pendingReceipts } from "@/server/order-receipts";
/** «هل تم إنجاز الطلب؟» بعد اتفاق الطلب: ما ينتظر تأكيد المستخدم أو تقييمه، والإجابة عليه. */
export const GET = api(async (request) =>
  json({ items: await pendingReceipts(await requireUser(request)) }),
);
export const POST = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("receipt:" + user.id, 60, 3600);
  return json(await answerReceipt(user, await jsonBody(request)));
}, true);
