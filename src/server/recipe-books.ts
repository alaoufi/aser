import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { can } from "../lib/permissions";
import { db } from "./db";
import { HttpError } from "./security";
import { rateLimit } from "./auth";

/**
 * «طباعة كتاب» من مكتبة الطبخات (طلب المالك 2026-12-19): الإدارة تختار من الطبخات المعتمدة ما يدخل الكتاب،
 * وترتبه في فصول تكتبها، وتعدّل نص كل طبخة في نسخة الكتاب وحدها («بتصرف»)، وتكتب بيانات التسجيل. كل النصوص
 * معبأة باقتراح جاهز قابل للتعديل، عدا ما يتغير مع كل طبعة (الردمك ورقم الإيداع واسم الكاتب) فيبقى فارغًا.
 * الكتاب مسودة تُحفظ وتُفتح وتُطبع (أو تُحفظ PDF) متى شاءت الإدارة. لمن أُعطي قسم «recipes».
 */
const line = (max: number) => z.string().trim().max(max).default("");
const text = (max: number) => z.string().max(max).default("");
const bookRecipe = z.object({
  /** الطبخة الأصلية في المكتبة (للمرجع فقط؛ النص هنا نسخة الكتاب). */
  sourceId: z.uuid().nullable().default(null),
  title: z.string().trim().min(1).max(160),
  byline: line(120),
  ingredients: text(8000),
  method: text(15000),
  benefits: text(4000),
  notes: text(4000),
  image: z
    .string()
    .regex(/^\/api\/recipes\/media\/[0-9a-f-]{36}$/)
    .nullable()
    .default(null),
});
const chapter = z.object({
  id: z.string().min(1).max(40),
  title: z.string().trim().min(1).max(120),
  intro: text(3000),
  recipes: z.array(bookRecipe).max(300).default([]),
});
const bookContent = z.object({
  title: z.string().trim().min(1).max(200),
  subtitle: line(300),
  author: line(200),
  publisher: line(200),
  isbn: line(40),
  depositNo: line(60),
  edition: line(60),
  year: line(20),
  place: line(100),
  rights: text(3000),
  dedication: text(2000),
  intro: text(10000),
  closing: text(6000),
  backCover: text(2000),
  /** نموذج الغلاف (طلب المالك 2026-12-19: «تصميم الغلاف اقترح مجموعة نماذج»). */
  cover: z
    .enum(["sadu", "palm", "saffron", "classic", "najdi"])
    .default("sadu"),
  chapters: z.array(chapter).max(40).default([]),
});
export type BookContent = z.infer<typeof bookContent>;
export type Book = BookContent & {
  id: string;
  createdAt: string;
  updatedAt: string;
};

function allowed(user: SessionUser) {
  if (!can(user, "recipes"))
    throw new HttpError(403, "طباعة الكتب لمن أُعطي قسم مكتبة الطبخات");
}

/** كتاب جديد بنصوص مقترحة جاهزة؛ الفارغ فقط ما يتغير مع كل طبعة. */
function defaultBook(): BookContent {
  const year = String(new Date().getFullYear());
  return {
    title: "من مطبخ جدتنا",
    subtitle: "طبخات أهلنا كما كتبوها بأيديهم في مكتبة أكلات جدتنا",
    author: "",
    publisher: "أكلات جدتنا",
    isbn: "",
    depositNo: "",
    edition: "الطبعة الأولى",
    year,
    place: "المملكة العربية السعودية",
    rights:
      "جميع الحقوق محفوظة لأكلات جدتنا. لا يجوز نسخ هذا الكتاب أو أي جزء منه أو نشره أو نقله بأي وسيلة، إلكترونية كانت أو ورقية، دون إذن كتابي مسبق من الناشر. الطبخات منشورة بإذن كاتبيها، وحُررت نصوصها بتصرف يسير للطباعة.",
    dedication:
      "إلى جداتنا وأمهاتنا،\nاللواتي علّمننا أن الطبخ محبة تُقدَّم في صحن،\nوأن البيت يُعرف من رائحة مطبخه.",
    intro:
      "في كل بيت طبخة لا تُكتب في كتاب، تحفظها الأيدي قبل الأوراق، وتنتقل من جدة إلى أم إلى بنت. ومن هنا وُلدت مكتبة أكلات جدتنا: مكان يكتب فيه أهلنا طبخاتهم كما يعرفونها، بمقاديرها وطريقتها وأسرارها الصغيرة، لتبقى ولا تضيع.\n\nيجمع هذا الكتاب مختارات من تلك الطبخات بعد مراجعتها، مرتبة في فصول يسهل الرجوع إليها. لكل طبخة اسم كاتبها، ومكوناتها بمقاديرها، وطريقة تحضيرها خطوة بخطوة، وما ذكره من فوائدها وملاحظاته.\n\nنرجو أن يجد فيه القارئ طعم البيت، وأن يكون عونًا لكل من أراد أن يطبخ لأهله كما طبخت جداتنا.",
    closing:
      "انتهى الكتاب، ولم تنتهِ الطبخات. ففي مكتبة أكلات جدتنا طبخات جديدة كل يوم يكتبها أهلنا من بيوتهم.\n\nإن كانت لديك طبخة تحب أن تبقى، فاكتبها في المكتبة لتكون في الطبعة القادمة.",
    cover: "sadu",
    backCover:
      "طبخات بيوتنا كما كتبها أهلها: مقادير واضحة، وطريقة خطوة بخطوة، ونكهة لا تُنسى.\nمن مكتبة أكلات جدتنا — jdtna.sa",
    chapters: [
      { id: "c1", title: "الأطباق الرئيسية", intro: "", recipes: [] },
      { id: "c2", title: "الشوربات والمقبلات", intro: "", recipes: [] },
      { id: "c3", title: "المخبوزات", intro: "", recipes: [] },
      { id: "c4", title: "الحلويات", intro: "", recipes: [] },
      { id: "c5", title: "المشروبات", intro: "", recipes: [] },
    ],
  };
}

type Row = {
  id: string;
  title: string;
  content: Partial<BookContent>;
  createdAt: string;
  updatedAt: string;
};
const shape = (r: Row): Book => ({
  ...defaultBook(),
  ...r.content,
  title: r.title,
  id: r.id,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});
const SELECT = `SELECT id,title,content,created_at AS "createdAt",updated_at AS "updatedAt" FROM jdatna.recipe_books`;

/** مسودات الكتب، الأحدث أولًا، مع عدد طبخات كل كتاب. */
export async function listBooks(user: SessionUser) {
  allowed(user);
  const rows = (
    await db().query(`${SELECT} ORDER BY updated_at DESC LIMIT 100`)
  ).rows as Row[];
  return rows.map((r) => {
    const b = shape(r);
    return {
      id: b.id,
      title: b.title,
      updatedAt: b.updatedAt,
      chapters: b.chapters.length,
      recipes: b.chapters.reduce((n, c) => n + c.recipes.length, 0),
    };
  });
}

export async function getBook(user: SessionUser, id: string) {
  allowed(user);
  if (!z.uuid().safeParse(id).success)
    throw new HttpError(404, "الكتاب غير موجود");
  const row = (await db().query(`${SELECT} WHERE id=$1`, [id])).rows[0] as
    Row | undefined;
  if (!row) throw new HttpError(404, "الكتاب غير موجود");
  return shape(row);
}

/** كتاب جديد بالنصوص المقترحة. */
export async function createBook(user: SessionUser) {
  allowed(user);
  await rateLimit("recipe-books:" + user.id, 60, 3600);
  const id = randomUUID();
  const content = defaultBook();
  await db().query(
    "INSERT INTO jdatna.recipe_books(id,title,content,created_by) VALUES($1,$2,$3,$4)",
    [id, content.title, JSON.stringify(content), user.id],
  );
  return getBook(user, id);
}

export async function saveBook(user: SessionUser, id: string, input: unknown) {
  allowed(user);
  await rateLimit("recipe-books:" + user.id, 600, 3600);
  const parsed = bookContent.safeParse(input);
  if (!parsed.success)
    throw new HttpError(
      400,
      parsed.error.issues[0]?.path.includes("title")
        ? "اكتب عنوان الكتاب وعنوان كل فصل واسم كل طبخة"
        : "تحقق من بيانات الكتاب",
    );
  const content = parsed.data;
  const result = await db().query(
    "UPDATE jdatna.recipe_books SET title=$2,content=$3,updated_at=now() WHERE id=$1",
    [z.uuid().parse(id), content.title, JSON.stringify(content)],
  );
  if (!result.rowCount) throw new HttpError(404, "الكتاب غير موجود");
  return getBook(user, id);
}

export async function deleteBook(user: SessionUser, id: string) {
  allowed(user);
  await db().query("DELETE FROM jdatna.recipe_books WHERE id=$1", [
    z.uuid().parse(id),
  ]);
  return { ok: true };
}
