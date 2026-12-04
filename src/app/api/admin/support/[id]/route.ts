import { api, json, jsonBody } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import { adminAnswer, adminTicket } from "@/server/support";
type Context = { params: Promise<{ id: string }> };
/** المحادثة كاملة للإدارة، وتُعلَّم مقروءة. */
export const GET = api(async (request, context: Context) =>
  json(
    await adminTicket(await requireUser(request), (await context.params).id),
  ),
);
/** {body?, status?}: رد الإدارة أو تغيير الحالة. */
export const POST = api(async (request, context: Context) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 120, 3600);
  return json(
    await adminAnswer(user, (await context.params).id, await jsonBody(request)),
  );
}, true);
