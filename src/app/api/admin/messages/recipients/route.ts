import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { findRecipients } from "@/server/admin-messages";
/** البحث عن مستلمي الرسالة بالفئة والاسم أو الجوال. */
export const GET = api(async (request) => {
  const params = new URL(request.url).searchParams;
  return json(
    await findRecipients(await requireUser(request), {
      audience: params.get("audience") ?? "",
      q: params.get("q") ?? "",
    }),
  );
});
