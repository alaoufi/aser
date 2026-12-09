import { api, json } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import { msg } from "@/server/messages";
import { sendTestPush } from "@/server/push";
export const runtime = "nodejs";
/** إشعار تجريبي لأجهزة الحساب بعد عشر ثوانٍ، ليتأكد العضو أنه يصل والتطبيق مغلق. */
export const POST = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("push-test:" + user.id, 5, 3600);
  return json({
    devices: await sendTestPush(user.id, {
      title: await msg("pushTest.title"),
      body: await msg("pushTest.body"),
      url: "/notifications",
      tag: "push-test",
    }),
  });
}, true);
