import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { moderationCounts } from "@/server/moderation";
/** أرقام «مراقبة التقييمات والمحادثات»: المشبوه غير المراجَع، والتقييمات المنخفضة، والمخفية. */
export const GET = api(async (request) =>
  json(await moderationCounts(await requireUser(request))),
);
