import { api, json, jsonBody } from "@/server/http";
import { countRecipe } from "@/server/recipes";
import { sessionUser } from "@/server/auth";
/** عدّاد تنزيل الـ PDF أو المشاركة للطبخة المنشورة (طلب المالك 2026-12-20). */
export const POST = api(async (request, context) => {
  const { id } = await context.params;
  const user = await sessionUser(request).catch(() => null);
  const who =
    user?.id ??
    request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ??
    "anon";
  return json(await countRecipe(id, await jsonBody(request), who));
}, true);
