import { api, json, jsonBody } from "@/server/http";
import { sessionUser } from "@/server/auth";
import { recordVisitSession } from "@/server/traffic";
/** نبضات «مصادر الزوار والمناطق»: بدء الجلسة، والصفحات، والتفاعل، وخطوات التسجيل. */
export const POST = api(async (request) => {
  const body = await jsonBody(request).catch(() => null);
  return json(
    await recordVisitSession(request, await sessionUser(request), body),
  );
}, true);
