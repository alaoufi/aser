import { z } from "zod";
import { api, json, jsonBody } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import { adminRecipes, reviewRecipe } from "@/server/recipes";
const status = (request: Request) =>
  z
    .enum(["pending", "approved", "rejected"])
    .catch("pending")
    .parse(new URL(request.url).searchParams.get("status"));
/** مراجعة «مكتبة الطبخات» لمن أُعطي قسمها. */
export const GET = api(async (request) =>
  json(await adminRecipes(await requireUser(request), status(request))),
);
export const PUT = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 300, 3600);
  await reviewRecipe(user, await jsonBody(request));
  return json(await adminRecipes(user, status(request)));
}, true);
