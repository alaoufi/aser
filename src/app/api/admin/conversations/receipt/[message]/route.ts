import { api } from "@/server/http";
import { requireUser } from "@/server/auth";
import { adminReceipt } from "@/server/chat";
import { receiptResponse } from "@/server/chat-receipt";
export const runtime = "nodejs";
type Context = { params: Promise<{ message: string }> };
/** السند للإدارة (كل المحادثات أو المحذوفة)، بقاعدة الصوت والصور. */
export const GET = api(async (request, context: Context) =>
  receiptResponse(
    await adminReceipt(
      await requireUser(request),
      (await context.params).message,
    ),
    new URL(request.url).searchParams.get("download") === "1",
    "private, no-store",
  ),
);
