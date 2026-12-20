import { api, json, jsonBody } from "@/server/http";
import { requireUser } from "@/server/auth";
import { addRecipe, publicRecipes, recipeSort } from "@/server/recipes";
/** «مكتبة الطبخات»: المعتمدة للجميع، والإضافة لأي عضو مسجّل (تُراجع قبل النشر). */
export const GET = api(async (request) => {
  const sp = new URL(request.url).searchParams;
  return json({
    recipes: await publicRecipes(
      sp.get("q") ?? "",
      recipeSort(sp.get("sort")),
      sp.get("cat") ?? "",
    ),
  });
});
export const POST = api(async (request) => {
  const user = await requireUser(request);
  return json(await addRecipe(user, await jsonBody(request)), 201);
}, true);
