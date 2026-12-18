import { api, json, readBoundedBody } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import { adminMessages, sendAdminMessage } from "@/server/admin-messages";
import { HttpError } from "@/server/security";
export const runtime = "nodejs";
/** «مراسلة الأعضاء والأسر»: الرسائل المرسلة (GET)، وإرسال رسالة بصورة اختيارية (POST، نموذج متعدد الأجزاء). */
export const GET = api(async (request) =>
  json(await adminMessages(await requireUser(request))),
);
export const POST = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("admin-messages:" + user.id, 30, 3600);
  const raw = await readBoundedBody(request, 6 * 1024 * 1024);
  const form = await new Request(request.url, {
    method: "POST",
    headers: { "content-type": request.headers.get("content-type") ?? "" },
    body: raw,
  }).formData();
  let data: unknown;
  try {
    data = JSON.parse(String(form.get("data") ?? ""));
  } catch {
    throw new HttpError(400, "بيانات الرسالة غير صحيحة");
  }
  const file = form.get("image");
  return json(
    await sendAdminMessage(
      user,
      data,
      file instanceof File && file.size ? file : null,
    ),
    201,
  );
}, true);
