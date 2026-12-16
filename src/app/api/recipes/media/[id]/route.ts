import { api } from "@/server/http";
import { sessionUser } from "@/server/auth";
import { recipeImage } from "@/server/recipes";
export const runtime = "nodejs";
/** صورة الطبخة: المعتمدة للجميع، وغيرها لكاتبها ولمسؤول المكتبة. */
export const GET = api(async (request, context) => {
  const { id } = await context.params;
  const image = await recipeImage(id, await sessionUser(request));
  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.mime,
      "Cache-Control": image.public
        ? "public, max-age=86400"
        : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
});
