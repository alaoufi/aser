import { api, json } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import { msg } from "@/server/messages";
import { pushDeviceReport, sendTestPush } from "@/server/push";
import { TEST_TAG } from "@/server/notifications";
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
      tag: TEST_TAG,
    }),
  });
}, true);
/** نتيجة آخر إرسال لكل جهاز في الحساب، بعد الإشعار التجريبي. */
export const GET = api(async (request) => {
  const user = await requireUser(request);
  return json({ devices: await pushDeviceReport(user.id) });
});
