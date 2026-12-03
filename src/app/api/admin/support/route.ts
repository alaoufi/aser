import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { adminTickets } from "@/server/support";
/** «رسائل المستخدمين»: ?status=open|answered|closed|all&topic=…&q=… */
export const GET = api(async (request) => {
  const params = Object.fromEntries(
    [...new URL(request.url).searchParams].filter(([, v]) => v !== ""),
  );
  return json(await adminTickets(await requireUser(request), params));
});
