import { api, json, jsonBody } from "@/server/http";
import { requireUser } from "@/server/auth";
import { likeRecipe } from "@/server/recipes";
/** الإعجاب بالطبخة المنشورة أو إلغاؤه (طلب المالك 2026-12-19). */
export const PUT = api(async (request, context) => {
  const { id } = await context.params;
  return json(
    await likeRecipe(await requireUser(request), id, await jsonBody(request)),
  );
}, true);
