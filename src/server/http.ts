import { ZodError } from "zod";
import { HttpError, assertOrigin } from "./security";
/** نص خطأ عام من «نصوص الموقع» (x.err.*)، والأصل إن تعذر. */
async function errorTextSafe(message: string) {
  return (await import("./messages")).errorText(message).catch(() => message);
}
export function api(
  handler: (request: Request, context: any) => Promise<Response>,
  mutating = false,
) {
  return async (request: Request, context: any) => {
    try {
      if (mutating) {
        assertOrigin(request);
        const length = Number(request.headers.get("content-length") ?? 0);
        if (length > 11 * 1024 * 1024)
          throw new HttpError(413, "حجم الطلب كبير");
      }
      return await handler(request, context);
    } catch (error) {
      if (error instanceof HttpError && error.status === 403) {
        // رفض مصدر الطلب، أو محاولة دخول مسار إدارة بلا صلاحية: يُسجَّل في «سجل الأمان».
        const path = new URL(request.url).pathname;
        const origin = error.message === "مصدر الطلب غير مسموح";
        if (origin || path.startsWith("/api/admin")) {
          const { recordSecurityEvent } = await import("./security-events");
          await recordSecurityEvent(
            origin ? "origin.rejected" : "access.denied",
            { request, detail: `${request.method} ${path}` },
          );
        }
      }
      if (error instanceof HttpError) {
        // رسالة من «نصوص الموقع» حين يحدد الخطأ مفتاحها (textKey)، وإلا نصه الأصلي.
        const { textKey, textVars, ...details } = (error.details ?? {}) as {
          textKey?: string;
          textVars?: Record<string, string | number>;
        };
        let message = error.message;
        const messages = await import("./messages");
        if (textKey) {
          const { isSiteTextKey } = await import("../lib/site-texts");
          if (isSiteTextKey(textKey))
            message =
              (await messages.msg(textKey, textVars).catch(() => "")) ||
              message;
        } else message = await messages.errorText(message).catch(() => message);
        return Response.json(
          { error: message, ...details },
          { status: error.status, headers: { "Cache-Control": "no-store" } },
        );
      }
      if (error instanceof ZodError)
        return Response.json(
          {
            error: await (
              await import("./messages")
            )
              .errorText(error.issues[0]?.message ?? "بيانات غير صحيحة")
              .catch(() => error.issues[0]?.message ?? "بيانات غير صحيحة"),
            // اسم الخانة المانعة، فتعلّمها الواجهة بإطار أحمر وتنتقل إليها.
            ...(typeof error.issues[0]?.path?.[0] === "string"
              ? { field: error.issues[0].path[0] }
              : {}),
          },
          { status: 400 },
        );
      if (error instanceof SyntaxError)
        return Response.json(
          { error: await errorTextSafe("بيانات الطلب غير صحيحة") },
          { status: 400 },
        );
      if (error && typeof error === "object" && "code" in error) {
        if (error.code === "23505")
          return json(
            {
              error: await errorTextSafe("السجل موجود بالفعل أو الرابط مستخدم"),
            },
            409,
          );
        if (
          error.code === "23503" ||
          error.code === "23514" ||
          error.code === "22007" ||
          error.code === "22008"
        )
          return json(
            {
              error: await errorTextSafe(
                "تحقق من البيانات والارتباط بالسجلات المعتمدة",
              ),
            },
            400,
          );
      }
      console.error("API request failed", {
        name: error instanceof Error ? error.name : "UnknownError",
      });
      return Response.json(
        {
          error: await errorTextSafe("تعذر إكمال الطلب، يرجى المحاولة لاحقًا"),
        },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
  };
}
export async function readBoundedBody(request: Request, max: number) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) {
        await reader.cancel();
        throw new HttpError(413, "حجم الطلب كبير");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}
export async function jsonBody(request: Request) {
  const bytes = await readBoundedBody(request, 64000);
  return JSON.parse(new TextDecoder().decode(bytes));
}
export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
