import { api, json, jsonBody } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import { setRatingHidden } from "@/server/moderation";
type Context = { params: Promise<{ id: string }> };
/** {hidden, reason}: إخفاء التقييم بسبب، أو إرجاعه. */
export const POST = api(async (request, context: Context) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 120, 3600);
  return json(
    await setRatingHidden(
      user,
      (await context.params).id,
      await jsonBody(request),
    ),
  );
}, true);
