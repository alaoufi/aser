import { api, json, readBoundedBody } from "@/server/http";
import { requireUser } from "@/server/auth";
import { deleteBook, getBook, saveBook } from "@/server/recipe-books";
/** كتاب واحد: فتحه وحفظه وحذفه. */
export const GET = api(async (request, context) => {
  const { id } = await context.params;
  return json(await getBook(await requireUser(request), id));
});
export const PUT = api(async (request, context) => {
  const { id } = await context.params;
  return json(
    await saveBook(
      await requireUser(request),
      id,
      // كتاب كامل بنصوص طبخاته: حد أكبر من الطلبات العادية (64KB).
      JSON.parse(
        new TextDecoder().decode(await readBoundedBody(request, 2_000_000)),
      ),
    ),
  );
}, true);
export const DELETE = api(async (request, context) => {
  const { id } = await context.params;
  return json(await deleteBook(await requireUser(request), id));
}, true);
