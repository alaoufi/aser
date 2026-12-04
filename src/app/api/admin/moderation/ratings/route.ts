import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { adminRatings } from "@/server/moderation";
/** ?show=all|low|comment|hidden&kind=…&q=…&before=… */
export const GET = api(async (request) => {
  const params = Object.fromEntries(
    [...new URL(request.url).searchParams].filter(([, v]) => v !== ""),
  );
  return json(await adminRatings(await requireUser(request), params));
});
