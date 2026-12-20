import { z } from "zod";
import { api, json, jsonBody } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import {
  adminAutoCategorize,
  adminRecipes,
  adminSetRecipeCategory,
} from "@/server/recipes";
const status = (request: Request) =>
  z
    .enum(["pending", "approved", "rejected"])
    .catch("pending")
    .parse(new URL(request.url).searchParams.get("status"));
/** تصنيف طبخة واحدة من الإدارة، وتعود القائمة محدثة. */
export const PUT = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 300, 3600);
  await adminSetRecipeCategory(user, await jsonBody(request));
  return json(await adminRecipes(user, status(request)));
}, true);
/** التصنيف التلقائي للطبخات بلا تصنيف، مع ما صُنّف وما بقي. */
export const POST = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 300, 3600);
  const result = await adminAutoCategorize(user);
  return json({ ...result, ...(await adminRecipes(user, status(request))) });
}, true);
