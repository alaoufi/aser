import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { myRecipes } from "@/server/recipes";
/** طبخات العضو بحالاتها. */
export const GET = api(async (request) =>
  json({ recipes: await myRecipes(await requireUser(request)) }),
);
