import { api, json, readBoundedBody } from "@/server/http";
import { requireUser, rateLimit } from "@/server/auth";
import { IMAGE_MAX_BYTES, sendImage } from "@/server/chat";
import { HttpError } from "@/server/security";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
/** إرسال صورة في محادثة: الملف في حقل file، والتعليق (اختياري) في caption. */
export const POST = api(async (request, context: Context) => {
  const user = await requireUser(request);
  await rateLimit("chat-send:" + user.id, 120, 3600);
  await rateLimit("chat-image:" + user.id, 40, 3600);
  const limit = IMAGE_MAX_BYTES + 64 * 1024;
  if (Number(request.headers.get("content-length")) > limit)
    throw new HttpError(413, "الصورة أكبر من المسموح", {
      textKey: "chat.image.tooBig",
    });
  const body = await readBoundedBody(request, limit);
  const form = await new Request(request.url, {
    method: "POST",
    headers: { "content-type": request.headers.get("content-type") ?? "" },
    body,
  }).formData();
  const file = form.get("file");
  if (!(file instanceof File))
    throw new HttpError(400, "الصورة فارغة", { textKey: "chat.image.empty" });
  return json(
    await sendImage(
      user,
      (await context.params).id,
      new Uint8Array(await file.arrayBuffer()),
      form.get("caption"),
    ),
    201,
  );
}, true);
