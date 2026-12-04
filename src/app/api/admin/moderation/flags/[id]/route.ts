import { api, json, jsonBody } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import { flagContext, reviewFlag } from "@/server/moderation";
type Context = { params: Promise<{ id: string }> };
/** ما حول الرسالة المعلَّمة (يُسجَّل الفتح). */
export const GET = api(async (request, context: Context) =>
  json(
    await flagContext(await requireUser(request), (await context.params).id),
  ),
);
/** {decision: ok|warned, note}: قرار الإدارة. */
export const POST = api(async (request, context: Context) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 120, 3600);
  return json(
    await reviewFlag(user, (await context.params).id, await jsonBody(request)),
  );
}, true);
