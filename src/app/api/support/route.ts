import { api, json, jsonBody } from "@/server/http";
import { requireUser } from "@/server/auth";
import { createTicket, myTickets, myUnreadSupport } from "@/server/support";
/** «رسائلي للإدارة»: موضوعات العضو وغير المقروء. */
export const GET = api(async (request) => {
  const user = await requireUser(request);
  return json({
    rows: await myTickets(user),
    unread: await myUnreadSupport(user),
  });
});
/** {topic, subject, body}: رسالة جديدة للإدارة. */
export const POST = api(async (request) => {
  const user = await requireUser(request);
  return json(await createTicket(user, await jsonBody(request)), 201);
}, true);
