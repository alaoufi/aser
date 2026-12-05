import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { notificationsBox } from "@/server/notifications";
/** «صندوق الإشعارات» للعضو: كل إشعاراته، ?before= للأقدم. */
export const GET = api(async (request) =>
  json(
    await notificationsBox(
      await requireUser(request),
      Object.fromEntries(new URL(request.url).searchParams),
    ),
  ),
);
