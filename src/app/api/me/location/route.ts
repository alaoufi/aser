import { api, json, jsonBody } from "@/server/http";
import { getCities } from "@/server/catalog";
import { requireUser, rateLimit } from "@/server/auth";
import {
  clearMyLocation,
  myLocation,
  saveMyLocation,
} from "@/server/member-location";
/** موقع العميل المحفوظ للتوصيل (2026-12-13). */
export const GET = api(async (request) => {
  const user = await requireUser(request);
  const [location, cities] = await Promise.all([myLocation(user), getCities()]);
  return json({ location, cities });
});
export const PUT = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("member-location:" + user.id, 30, 3600);
  return json({
    location: await saveMyLocation(user, await jsonBody(request)),
  });
}, true);
export const DELETE = api(async (request) => {
  const user = await requireUser(request);
  return json({ location: await clearMyLocation(user) });
}, true);
