import { api, json, readBoundedBody } from "@/server/http";
import { rateLimit, requireUser } from "@/server/auth";
import { addRecipeImage } from "@/server/recipes";
import { HttpError } from "@/server/security";
export const runtime = "nodejs";
/** صورة واحدة في كل طلب (حتى 4 للطبخة). */
export const POST = api(async (request, context) => {
  const user = await requireUser(request);
  await rateLimit("recipe-images:" + user.id, 60, 3600);
  const { id } = await context.params;
  const raw = await readBoundedBody(request, 6 * 1024 * 1024);
  const form = await new Request(request.url, {
    method: "POST",
    headers: { "content-type": request.headers.get("content-type") ?? "" },
    body: raw,
  }).formData();
  const file = form.get("file");
  if (!(file instanceof File) || !file.size)
    throw new HttpError(400, "اختر صورة الطبخة");
  return json(await addRecipeImage(user, id, file), 201);
}, true);
