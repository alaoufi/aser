import { api, json } from "@/server/http";
import { sessionUser } from "@/server/auth";
import { recordRecipeView } from "@/server/views";
/** تسجيل مشاهدة صفحة الطبخة، ويرد العدد (طلب المالك 2026-12-20). */
export const POST = api(async (request, context) => {
  const { id } = await context.params;
  const user = await sessionUser(request).catch(() => null);
  return json(await recordRecipeView(request, user, id));
}, true);
