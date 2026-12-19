import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { createBook, listBooks } from "@/server/recipe-books";
/** مسودات «كتاب الطبخات» (طلب المالك 2026-12-19)، وإنشاء كتاب جديد بنصوص مقترحة. */
export const GET = api(async (request) =>
  json({ books: await listBooks(await requireUser(request)) }),
);
export const POST = api(
  async (request) => json(await createBook(await requireUser(request)), 201),
  true,
);
