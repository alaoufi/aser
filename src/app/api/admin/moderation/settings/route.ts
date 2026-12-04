import { api, json, jsonBody } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import {
  moderationSettings,
  saveModerationSettings,
} from "@/server/moderation";
/** قواعد الفحص الآلي وقائمة الألفاظ. */
export const GET = api(async (request) =>
  json(await moderationSettings(await requireUser(request))),
);
export const PUT = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 60, 3600);
  return json(await saveModerationSettings(user, await jsonBody(request)));
}, true);
