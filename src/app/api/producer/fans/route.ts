import { api, json, jsonBody } from "@/server/http";
import { requireUser } from "@/server/auth";
import { familyFans, setNotificationMute } from "@/server/family-social";
/** لوحة الأسرة ← «المعجبون والمتابعون»: القوائم (GET)، وتشغيل إشعار أو إيقافه (PATCH). للأسرة صاحبة الحساب. */
export const GET = api(async (request) =>
  json(await familyFans(await requireUser(request))),
);
export const PATCH = api(async (request) => {
  const user = await requireUser(request);
  return json(await setNotificationMute(user, await jsonBody(request)));
}, true);
