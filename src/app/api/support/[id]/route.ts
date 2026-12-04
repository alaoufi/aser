import { api, json, jsonBody } from "@/server/http";
import { requireUser } from "@/server/auth";
import { replyAsMember, ticketForMember } from "@/server/support";
type Context = { params: Promise<{ id: string }> };
/** محادثة العضو مع الإدارة (موضوعه فقط). */
export const GET = api(async (request, context: Context) =>
  json(
    await ticketForMember(
      await requireUser(request),
      (await context.params).id,
    ),
  ),
);
/** {body}: رد العضو. */
export const POST = api(async (request, context: Context) => {
  const user = await requireUser(request);
  return json(
    await replyAsMember(
      user,
      (await context.params).id,
      await jsonBody(request),
    ),
  );
}, true);
