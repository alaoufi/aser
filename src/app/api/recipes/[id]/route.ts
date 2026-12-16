import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { deleteMyRecipe } from "@/server/recipes";
/** الكاتب يحذف طبخته. */
export const DELETE = api(async (request, context) => {
  const { id } = await context.params;
  return json(await deleteMyRecipe(await requireUser(request), id));
}, true);
