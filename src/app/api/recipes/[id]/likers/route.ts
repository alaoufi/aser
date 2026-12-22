import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { recipeLikers } from "@/server/recipes";
/** أسماء المعجبين بالطبخة، لكاتبها وللإدارة (طلب المالك 2026-12-22). */
export const GET = api(async (request, context) => {
  const { id } = await context.params;
  return json({
    likers: await recipeLikers(await requireUser(request), id),
  });
});
