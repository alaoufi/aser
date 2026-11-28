import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { adminCertificates } from "@/server/certificates";
/** «شهادات التميز»: الصادرة، والأسر في الطريق إليها. */
export const GET = api(async (request) =>
  json(await adminCertificates(await requireUser(request))),
);
