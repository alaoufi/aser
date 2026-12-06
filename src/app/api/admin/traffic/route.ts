import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { adminTraffic } from "@/server/traffic";
/** «مصادر الزوار والمناطق»: ?days=1|7|30|90&source=… */
export const GET = api(async (request) => {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return json(await adminTraffic(await requireUser(request), params));
});
