import { api, json, jsonBody } from "@/server/http";
import { requireUser, rateLimit } from "@/server/auth";
import { setLicenseExpiry } from "@/server/management";

type Context = { params: Promise<{ id: string }> };
/** الإدارة تكتب «انتهاء الرخصة» أو تصححه (قرار المالك 2026-11-29). */
export const POST = api(async (request, context: Context) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 120, 3600);
  const body = (await jsonBody(request)) as Record<string, unknown>;
  return json(
    await setLicenseExpiry(user, {
      producerId: (await context.params).id,
      expiresAt: body?.expiresAt ?? null,
    }),
  );
}, true);
