import { api, json, jsonBody } from "@/server/http";
import { requireUser } from "@/server/auth";
import { addRecipe, publicRecipes } from "@/server/recipes";
/** «مكتبة الطبخات»: المعتمدة للجميع، والإضافة لأي عضو مسجّل (تُراجع قبل النشر). */
export const GET = api(async (request) =>
  json({
    recipes: await publicRecipes(
      new URL(request.url).searchParams.get("q") ?? "",
    ),
  }),
);
export const POST = api(async (request) => {
  const user = await requireUser(request);
  return json(await addRecipe(user, await jsonBody(request)), 201);
}, true);
