import { api, json, readBoundedBody } from "@/server/http";
import { requireUser, rateLimit } from "@/server/auth";
import { sendReceipt } from "@/server/chat";
import { RECEIPT_MAX_BYTES } from "@/server/chat-receipt";
import { HttpError } from "@/server/security";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
/** رفع سند في محادثة: الملف (صورة أو PDF) في حقل file، والتعليق (اختياري) في caption. */
export const POST = api(async (request, context: Context) => {
  const user = await requireUser(request);
  await rateLimit("chat-send:" + user.id, 120, 3600);
  await rateLimit("chat-receipt:" + user.id, 30, 3600);
  const limit = RECEIPT_MAX_BYTES + 64 * 1024;
  if (Number(request.headers.get("content-length")) > limit)
    throw new HttpError(413, "السند أكبر من 10 ميجابايت", {
      textKey: "chat.receipt.tooBig",
    });
  const body = await readBoundedBody(request, limit);
  const form = await new Request(request.url, {
    method: "POST",
    headers: { "content-type": request.headers.get("content-type") ?? "" },
    body,
  }).formData();
  const file = form.get("file");
  if (!(file instanceof File))
    throw new HttpError(400, "الملف فارغ", { textKey: "chat.receipt.empty" });
  return json(
    await sendReceipt(
      user,
      (await context.params).id,
      new Uint8Array(await file.arrayBuffer()),
      file.name,
      form.get("caption"),
    ),
    201,
  );
}, true);
