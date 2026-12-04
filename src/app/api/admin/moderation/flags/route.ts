import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { adminFlags } from "@/server/moderation";
/** ?status=open|reviewed|all&reason=…&before=… */
export const GET = api(async (request) => {
  const params = Object.fromEntries(
    [...new URL(request.url).searchParams].filter(([, v]) => v !== ""),
  );
  return json(await adminFlags(await requireUser(request), params));
});
