import { api, json, jsonBody } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import { adminSettings, updateSetting } from "@/server/admin-settings";
/** «الإعدادات» بتبويبات: القيم القابلة للتعديل وروابط صفحات الإعدادات. */
export const GET = api(async (request) =>
  json(await adminSettings(await requireUser(request))),
);
/** {key, value}: تعديل إعداد واحد. */
export const PUT = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 120, 3600);
  return json(await updateSetting(user, await jsonBody(request)));
}, true);
