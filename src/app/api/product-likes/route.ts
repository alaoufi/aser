import { api, json, jsonBody } from "@/server/http";
import { requireUser, sessionUser } from "@/server/auth";
import { productLikes, setProductLike } from "@/server/family-social";
/** الإعجاب بالمنتج: العدد للجميع، والتغيير للعضو المسجّل. */
export const GET = api(async (request) =>
  json(
    await productLikes(
      new URL(request.url).searchParams.get("product") ?? "",
      await sessionUser(request),
    ),
  ),
);
export const POST = api(
  async (request) =>
    json(
      await setProductLike(await requireUser(request), await jsonBody(request)),
    ),
  true,
);
