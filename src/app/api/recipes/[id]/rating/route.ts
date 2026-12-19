import { api, json, jsonBody } from "@/server/http";
import { requireUser } from "@/server/auth";
import { rateRecipe } from "@/server/recipes";
/** تقييم الطبخة المنشورة من 1 إلى 5 نجوم (طلب المالك 2026-12-19). */
export const PUT = api(async (request, context) => {
  const { id } = await context.params;
  return json(
    await rateRecipe(await requireUser(request), id, await jsonBody(request)),
  );
}, true);
