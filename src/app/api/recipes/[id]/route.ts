import { api, json, jsonBody } from "@/server/http";
import { requireUser } from "@/server/auth";
import { deleteMyRecipe, updateMyRecipe } from "@/server/recipes";
/** الكاتب يعدّل طبخته (تعود للمراجعة). */
export const PATCH = api(async (request, context) => {
  const { id } = await context.params;
  return json(
    await updateMyRecipe(
      await requireUser(request),
      id,
      await jsonBody(request),
    ),
  );
}, true);
/** الكاتب يحذف طبخته. */
export const DELETE = api(async (request, context) => {
  const { id } = await context.params;
  return json(await deleteMyRecipe(await requireUser(request), id));
}, true);
