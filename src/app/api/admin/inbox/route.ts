import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { adminInbox } from "@/server/admin-inbox";
/** «صندوق الإشعارات»: ?status=open|handled|all&source=…&before=… (غير المعالَج أولًا). */
export const GET = api(async (request) => {
  const params = Object.fromEntries(
    [...new URL(request.url).searchParams].filter(([, v]) => v !== ""),
  );
  return json(await adminInbox(await requireUser(request), params));
});
