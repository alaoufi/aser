import { api, json, jsonBody } from "@/server/http";
import { requireUser, sessionUser } from "@/server/auth";
import { familySocial, setFamilySocial } from "@/server/family-social";
/** متابعة الأسرة والإعجاب بها: الأعداد للجميع، والتغيير للعضو المسجّل. */
export const GET = api(async (request) =>
  json(
    await familySocial(
      new URL(request.url).searchParams.get("producer") ?? "",
      await sessionUser(request),
    ),
  ),
);
export const POST = api(
  async (request) =>
    json(
      await setFamilySocial(
        await requireUser(request),
        await jsonBody(request),
      ),
    ),
  true,
);
