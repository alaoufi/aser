import { api, json, jsonBody } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import { actOnInbox } from "@/server/admin-inbox";
type Context = { params: Promise<{ id: string }> };
/** {action: seen|handled|reopen, note}: اطّلاع، أو «تمت المعالجة»، أو إعادة فتح. */
export const POST = api(async (request, context: Context) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 120, 3600);
  return json(
    await actOnInbox(user, (await context.params).id, await jsonBody(request)),
  );
}, true);
