import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { can } from "../lib/permissions";
import { db } from "./db";
import { normalizeArabic, normalized } from "./catalog";
import { dropPrivate, getPrivate, putPrivate } from "./storage";
import { HttpError } from "./security";
import { prepareProductImage } from "./media";
import { rateLimit } from "./auth";
import { msg } from "./messages";

/**
 * «مكتبة الطبخات» (طلب المالك 2026-12-16): أي عضو مسجّل يضيف طبخة باسمها ومكوناتها ومقاديرها وطريقتها،
 * وفوائدها وصورها وملاحظاتها اختيارية. يختار الكاتب اسمًا ظاهرًا أو «انسبها لاسمي الحقيقي» (اسم حسابه)،
 * ويختار السماح بطباعتها ونشرها. لا تظهر للعامة حتى تعتمدها الإدارة (صلاحية «recipes»).
 */
const RECIPE_MAX_IMAGES = 4;

export type RecipeStatus = "pending" | "approved" | "rejected";
export type Recipe = {
  id: string;
  title: string;
  ingredients: string;
  method: string;
  benefits: string;
  notes: string;
  authorName: string;
  useRealName: boolean;
  allowShare: boolean;
  status: RecipeStatus;
  reviewNote: string;
  createdAt: string;
  reviewedAt: string | null;
  /** الاسم الظاهر للعامة: اسم الحساب إن اختار الكاتب اسمه الحقيقي، وإلا الاسم المكتوب. */
  byline: string;
  images: string[];
  /** متوسط تقييم الأعضاء (1-5) أو null إن لم يقيّمها أحد، وعدد المقيّمين. */
  rating: number | null;
  ratingCount: number;
  /** تقييم الزائر الحالي إن قيّمها. */
  myStars?: number | null;
  /** عدد الإعجابات، وهل أعجب الزائر الحالي بها. */
  likes: number;
  liked?: boolean;
  /** تنزيلات الـ PDF ومرات المشاركة (طلب المالك 2026-12-20). */
  pdfDownloads: number;
  shares: number;
  /** مشاهدات صفحة الطبخة. */
  views: number;
  /** التصنيف من أقسام الأكلات (طلب المالك 2026-12-20)، أو null للطبخات القديمة. */
  categoryId: string | null;
  category: string | null;
  mine?: boolean;
};

const text = (max: number) => z.string().trim().max(max).default("");
const recipeSchema = z
  .object({
    title: z.string().trim().min(2, "اكتب اسم الطبخة").max(120),
    ingredients: z.string().trim().min(3, "اكتب المكونات والمقادير").max(5000),
    method: z.string().trim().min(3, "اكتب طريقة التحضير").max(10000),
    benefits: text(3000),
    notes: text(3000),
    authorName: z.string().trim().min(2, "اكتب الاسم الذي يظهر").max(80),
    useRealName: z.boolean().default(false),
    allowShare: z.boolean().default(false),
    categoryId: z
      .string()
      .trim()
      .max(30)
      .nullish()
      .transform((v) => v || null),
  })
  .strict();

/** التصنيف قسم ظاهر من أقسام الأكلات؛ غيره يُرفض برسالة واضحة. */
async function checkCategory(id: string | null) {
  if (!id) return;
  const ok = (
    await db().query(
      "SELECT 1 FROM jdatna.categories WHERE id=$1 AND NOT hidden",
      [id],
    )
  ).rowCount;
  if (!ok)
    throw new HttpError(400, "اختر تصنيفًا من القائمة", {
      textKey: "x.err.recipe.category",
    });
}

const SELECT = `SELECT r.id,r.title,r.ingredients,r.method,r.benefits,r.notes,r.author_name AS "authorName",
  r.use_real_name AS "useRealName",r.allow_share AS "allowShare",r.status,r.review_note AS "reviewNote",
  r.created_at AS "createdAt",r.reviewed_at AS "reviewedAt",r.user_id AS "userId",
  CASE WHEN r.use_real_name THEN u.name ELSE r.author_name END AS byline,
  COALESCE((SELECT array_agg('/api/recipes/media/'||i.id ORDER BY i.created_at) FROM jdatna.recipe_images i
    WHERE i.recipe_id=r.id), '{}') AS images,
  (SELECT round(avg(x.stars)::numeric,1)::float FROM jdatna.recipe_ratings x WHERE x.recipe_id=r.id) AS rating,
  (SELECT count(*)::int FROM jdatna.recipe_ratings x WHERE x.recipe_id=r.id) AS "ratingCount",
  (SELECT count(*)::int FROM jdatna.recipe_likes x WHERE x.recipe_id=r.id) AS likes,
  COALESCE((SELECT c.pdf_downloads FROM jdatna.recipe_counters c WHERE c.recipe_id=r.id),0) AS "pdfDownloads",
  COALESCE((SELECT c.shares FROM jdatna.recipe_counters c WHERE c.recipe_id=r.id),0) AS shares,
  COALESCE((SELECT c.views FROM jdatna.recipe_counters c WHERE c.recipe_id=r.id),0) AS views,
  r.category_id AS "categoryId",cat.name AS category
  FROM jdatna.recipes r JOIN jdatna.users u ON u.id=r.user_id
  LEFT JOIN jdatna.categories cat ON cat.id=r.category_id`;

type Row = Recipe & { userId: string };
const shape = (row: Row, user?: SessionUser | null): Recipe => {
  const { userId, ...rest } = row;
  return { ...rest, mine: Boolean(user && user.id === userId) };
};

let teaser: { at: number; value: { count: number; titles: string[] } } | null =
  null;
/** أي اعتماد أو رفض أو حذف أو تعديل يُظهر أثره في إعلان الرئيسية فورًا (طلب المالك 2026-12-20: «التكامل»). */
const dropTeaser = () => {
  teaser = null;
};
/**
 * لإعلان المكتبة في الرئيسية (طلب المالك 2026-12-18): عدد الطبخات المعتمدة وأحدث 10 أسماء.
 * يُحفظ في الذاكرة دقيقة واحدة حتى لا يضيف استعلامًا لكل فتح للرئيسية.
 */
export async function recipesTeaser() {
  if (teaser && Date.now() - teaser.at < 60_000) return teaser.value;
  const rows = (
    await db().query(
      `SELECT r.title,count(*) OVER()::int AS total FROM jdatna.recipes r
       WHERE r.status='approved' ORDER BY r.reviewed_at DESC NULLS LAST LIMIT 10`,
    )
  ).rows as { title: string; total: number }[];
  const value = {
    count: rows[0]?.total ?? 0,
    titles: rows.map((r) => r.title),
  };
  teaser = { at: Date.now(), value };
  return value;
}

/** ترتيب قائمة المكتبة (طلب المالك 2026-12-20): قائمة بيضاء حتى لا يدخل نص المستخدم في SQL. */
export const RECIPE_SORTS = {
  new: "r.reviewed_at DESC NULLS LAST",
  views: "views DESC, r.reviewed_at DESC NULLS LAST",
  likes: "likes DESC, r.reviewed_at DESC NULLS LAST",
  rating:
    'rating DESC NULLS LAST, "ratingCount" DESC, r.reviewed_at DESC NULLS LAST',
  title: 'r.title COLLATE "C"',
} as const;
export type RecipeSort = keyof typeof RECIPE_SORTS;
export const recipeSort = (v: unknown): RecipeSort =>
  typeof v === "string" && v in RECIPE_SORTS ? (v as RecipeSort) : "new";

/** الطبخات المعتمدة للعامة، مع بحث اختياري في الاسم والمكونات، وترتيب يختاره الزائر. */
export async function publicRecipes(
  q?: string,
  sort: RecipeSort = "new",
  /** تصنيف (قسم) يشمل أقسامه الفرعية (طلب المالك 2026-12-20)؛ فارغ = الكل. */
  category = "",
) {
  const term = (q ?? "").trim().slice(0, 80);
  const rows = (
    await db().query(
      `${SELECT} WHERE r.status='approved'
       AND ($1='' OR ${normalized("r.title")} LIKE '%'||$1||'%' OR ${normalized("r.ingredients")} LIKE '%'||$1||'%')
       AND ($2='' OR r.category_id IN (WITH RECURSIVE d AS (SELECT id FROM jdatna.categories WHERE id=$2
         UNION SELECT c.id FROM jdatna.categories c JOIN d ON c.parent_id=d.id) SELECT id FROM d))
       ORDER BY ($1<>'' AND ${normalized("r.title")} LIKE '%'||$1||'%') DESC, ${RECIPE_SORTS[recipeSort(sort)]} LIMIT 200`,
      // بحث متسامح مع الحروف المتشابهة كما في بحث المنتجات. الاسم والمكونات فقط، لا اسم التصنيف (بلاغ المالك
      // 2026-12-23: «مرقوق» أظهر «الجريش» لأن تصنيفه «الجريش والقرصان والمرقوق»)؛ وما طابق اسمه أولًا.
      [normalizeArabic(term.replace(/[%_\\]/g, "")), category.slice(0, 30)],
    )
  ).rows as Row[];
  return rows.map((r) => shape(r));
}

/** الطبخة لمن يحق له رؤيتها: المعتمدة للجميع، وغيرها لكاتبها ولمسؤول المكتبة. */
export async function getRecipe(id: string, user: SessionUser | null) {
  if (!z.uuid().safeParse(id).success) return null;
  const row = (await db().query(`${SELECT} WHERE r.id=$1`, [id])).rows[0] as
    Row | undefined;
  if (!row) return null;
  if (
    row.status !== "approved" &&
    user?.id !== row.userId &&
    !can(user, "recipes")
  )
    return null;
  const myStars = user
    ? ((
        await db().query(
          "SELECT stars FROM jdatna.recipe_ratings WHERE recipe_id=$1 AND user_id=$2",
          [id, user.id],
        )
      ).rows[0]?.stars ?? null)
    : null;
  const liked = user
    ? Boolean(
        (
          await db().query(
            "SELECT 1 FROM jdatna.recipe_likes WHERE recipe_id=$1 AND user_id=$2",
            [id, user.id],
          )
        ).rowCount,
      )
    : false;
  return { ...shape(row, user), myStars, liked };
}

/**
 * من أعجب بالطبخة (طلب المالك 2026-12-22: «لا أعرف من هم المعجبون»): الأسماء الأحدث فالأقدم (حتى 500)،
 * لكاتب الطبخة ولمن له صلاحية الطبخات فقط، كقائمة معجبي الأسرة.
 */
export async function recipeLikers(user: SessionUser, id: string) {
  if (!z.uuid().safeParse(id).success)
    throw new HttpError(404, await msg("x.err.recipes.notFound"));
  const owner = (
    await db().query("SELECT user_id FROM jdatna.recipes WHERE id=$1", [id])
  ).rows[0] as { user_id: string } | undefined;
  if (!owner) throw new HttpError(404, await msg("x.err.recipes.notFound"));
  if (owner.user_id !== user.id && !can(user, "recipes"))
    throw new HttpError(403, await msg("x.err.recipes.likersOwner"));
  return (
    await db().query(
      `SELECT u.name,l.created_at AS at FROM jdatna.recipe_likes l JOIN jdatna.users u ON u.id=l.user_id
        WHERE l.recipe_id=$1 AND u.deleted_at IS NULL ORDER BY l.created_at DESC LIMIT 500`,
      [id],
    )
  ).rows as { name: string; at: string }[];
}

/**
 * الإعجاب بالطبخة المنشورة (طلب المالك 2026-12-19): عضو مسجّل مرة واحدة، والضغط ثانية يلغيه. الكاتب لا يعجب
 * بطبخته. يعيد العدد الجديد والحالة.
 */
export async function likeRecipe(
  user: SessionUser,
  id: string,
  input: unknown,
) {
  const { on } = z.object({ on: z.boolean() }).strict().parse(input);
  if (!z.uuid().safeParse(id).success)
    throw new HttpError(404, await msg("x.err.recipes.notFound"));
  await rateLimit(`recipe-like:${user.id}`, 120, 3600);
  const recipe = (
    await db().query("SELECT user_id,status FROM jdatna.recipes WHERE id=$1", [
      id,
    ])
  ).rows[0] as { user_id: string; status: RecipeStatus } | undefined;
  if (!recipe || recipe.status !== "approved")
    throw new HttpError(404, await msg("x.err.recipes.notFound"));
  if (recipe.user_id === user.id)
    throw new HttpError(403, await msg("x.err.recipes.likeOwn"));
  const changed = (
    await db().query(
      on
        ? "INSERT INTO jdatna.recipe_likes(recipe_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING"
        : "DELETE FROM jdatna.recipe_likes WHERE recipe_id=$1 AND user_id=$2",
      [id, user.id],
    )
  ).rowCount;
  // إشعار صاحب الطبخة بالإعجاب الجديد (طلب المالك 2026-12-20)، بلا انتظار حتى لا يبطئ الزر.
  if (on && changed) void notifyRecipeLike(recipe.user_id, id, user);
  const likes = (
    await db().query(
      "SELECT count(*)::int AS n FROM jdatna.recipe_likes WHERE recipe_id=$1",
      [id],
    )
  ).rows[0].n as number;
  return { likes, liked: on };
}

/**
 * تقييم الطبخة (طلب المالك 2026-12-19): عضو مسجّل يقيّم الطبخة المنشورة من 1 إلى 5 مرة واحدة ويعدّله،
 * والكاتب لا يقيّم طبخته. يعيد المتوسط الجديد وعدد المقيّمين.
 */
export async function rateRecipe(
  user: SessionUser,
  id: string,
  input: unknown,
) {
  const { stars } = z
    .object({ stars: z.number().int().min(1).max(5) })
    .strict()
    .parse(input);
  if (!z.uuid().safeParse(id).success)
    throw new HttpError(404, await msg("x.err.recipes.notFound"));
  await rateLimit(`recipe-rate:${user.id}`, 60, 3600);
  const recipe = (
    await db().query("SELECT user_id,status FROM jdatna.recipes WHERE id=$1", [
      id,
    ])
  ).rows[0] as { user_id: string; status: RecipeStatus } | undefined;
  if (!recipe || recipe.status !== "approved")
    throw new HttpError(404, await msg("x.err.recipes.notFound"));
  if (recipe.user_id === user.id)
    throw new HttpError(403, await msg("x.err.recipes.rateOwn"));
  await db().query(
    `INSERT INTO jdatna.recipe_ratings(recipe_id,user_id,stars) VALUES($1,$2,$3)
     ON CONFLICT (recipe_id,user_id) DO UPDATE SET stars=EXCLUDED.stars, updated_at=now()`,
    [id, user.id, stars],
  );
  const row = (
    await db().query(
      `SELECT round(avg(stars)::numeric,1)::float AS rating, count(*)::int AS "ratingCount"
       FROM jdatna.recipe_ratings WHERE recipe_id=$1`,
      [id],
    )
  ).rows[0] as { rating: number; ratingCount: number };
  return { ...row, myStars: stars };
}

/** طبخات العضو بحالاتها (بانتظار المراجعة، منشورة، مرفوضة مع السبب). */
export async function myRecipes(user: SessionUser) {
  const rows = (
    await db().query(
      `${SELECT} WHERE r.user_id=$1 ORDER BY r.created_at DESC LIMIT 100`,
      [user.id],
    )
  ).rows as Row[];
  return rows.map((r) => shape(r, user));
}

/**
 * تنبيه مسؤولي المكتبة: طبخة جديدة للمراجعة، أو تعديل طبخة (رابطها نفسه، طلب المالك 2026-12-20).
 */
async function notifyReviewers(title: string, id: string, edited = false) {
  try {
    const { notifyUser } = await import("./push");
    const { recordAdminAlert } = await import("./admin-inbox");
    const url = edited ? `/recipes/${id}` : "/admin/recipes";
    const alert = await msg(
      edited ? "alert.recipe.editedTitle" : "alert.recipe.title",
    );
    await recordAdminAlert("recipes", {
      title: alert,
      body: title,
      url,
      tag: (edited ? "recipe-edit:" : "recipe:") + id,
    });
    const reviewers = (
      await db().query(
        "SELECT id FROM jdatna.users WHERE role='admin' OR 'recipes'=ANY(permissions)",
      )
    ).rows as { id: string }[];
    await Promise.all(
      reviewers.map((a) =>
        notifyUser(a.id, {
          title: alert,
          body: title,
          url,
          tag: (edited ? "recipe-edit:" : "recipe:") + id,
        }),
      ),
    );
  } catch {}
}

/** إضافة طبخة: تُحفظ «بانتظار المراجعة» وتُبلَّغ الإدارة. */
export async function addRecipe(user: SessionUser, input: unknown) {
  const v = recipeSchema.parse(input);
  await checkCategory(v.categoryId);
  await rateLimit("recipes:" + user.id, 20, 24 * 3600);
  const id = randomUUID();
  await db().query(
    `INSERT INTO jdatna.recipes(id,user_id,title,ingredients,method,benefits,notes,author_name,use_real_name,allow_share,category_id)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      id,
      user.id,
      v.title,
      v.ingredients,
      v.method,
      v.benefits,
      v.notes,
      v.authorName,
      v.useRealName,
      v.allowShare,
      v.categoryId,
    ],
  );
  await notifyReviewers(v.title, id);
  return { id, status: "pending" as const };
}

/** طبخة الكاتب نفسه (لإضافة الصور أو الحذف). */
async function ownRecipe(user: SessionUser, id: string) {
  const row = (
    await db().query(
      "SELECT id,status FROM jdatna.recipes WHERE id=$1 AND user_id=$2",
      [z.uuid().parse(id), user.id],
    )
  ).rows[0] as { id: string; status: RecipeStatus } | undefined;
  if (!row) throw new HttpError(404, "الطبخة غير موجودة");
  return row;
}

/**
 * الكاتب يعدّل طبخته (طلب المالك 2026-12-20): المنشورة تبقى منشورة ويصل الإدارة تنبيه «تم تعديل طبخة» برابطها،
 * والمرفوضة تعود للمراجعة. العدادات والتقييمات والإعجابات تبقى كما هي.
 */
export async function updateMyRecipe(
  user: SessionUser,
  id: string,
  input: unknown,
) {
  const recipe = await ownRecipe(user, id);
  const v = recipeSchema.parse(input);
  await checkCategory(v.categoryId);
  await rateLimit("recipes:edit:" + user.id, 60, 24 * 3600);
  await db().query(
    `UPDATE jdatna.recipes SET title=$2,ingredients=$3,method=$4,benefits=$5,notes=$6,author_name=$7,
       use_real_name=$8,allow_share=$9,category_id=$10,
       status=CASE WHEN status='rejected' THEN 'pending' ELSE status END,
       review_note=CASE WHEN status='rejected' THEN '' ELSE review_note END,updated_at=now() WHERE id=$1`,
    [
      recipe.id,
      v.title,
      v.ingredients,
      v.method,
      v.benefits,
      v.notes,
      v.authorName,
      v.useRealName,
      v.allowShare,
      v.categoryId,
    ],
  );
  dropTeaser();
  await notifyReviewers(v.title, recipe.id, recipe.status === "approved");
  return {
    id: recipe.id,
    status: recipe.status === "rejected" ? ("pending" as const) : recipe.status,
  };
}

/** صورة للطبخة (حتى 4): تُصغَّر وتُشفَّر كصور المنتجات. المنشورة تبقى منشورة (قرار المالك 2026-12-20)، والمرفوضة تعود للمراجعة. */
export async function addRecipeImage(
  user: SessionUser,
  recipeId: string,
  file: File,
) {
  const recipe = await ownRecipe(user, recipeId);
  const count = Number(
    (
      await db().query(
        "SELECT count(*) FROM jdatna.recipe_images WHERE recipe_id=$1",
        [recipe.id],
      )
    ).rows[0].count,
  );
  if (count >= RECIPE_MAX_IMAGES)
    throw new HttpError(400, `الحد ${RECIPE_MAX_IMAGES} صور لكل طبخة`, {
      textKey: "x.err.recipe.imagesMax",
      textVars: { n: RECIPE_MAX_IMAGES },
    });
  const data = await prepareProductImage(file);
  const id = randomUUID(),
    key = "private/recipe-images/" + id;
  await putPrivate(key, data);
  await db().query(
    "INSERT INTO jdatna.recipe_images(id,recipe_id,object_key,size) VALUES($1,$2,$3,$4)",
    [id, recipe.id, key, data.length],
  );
  if (recipe.status === "rejected")
    await db().query(
      "UPDATE jdatna.recipes SET status='pending',updated_at=now() WHERE id=$1",
      [recipe.id],
    );
  return { url: "/api/recipes/media/" + id };
}

const removeObjects = (keys: string[]) => dropPrivate(...keys);

async function deleteRecipeRow(id: string) {
  dropTeaser();
  const keys = (
    await db().query(
      "SELECT object_key FROM jdatna.recipe_images WHERE recipe_id=$1",
      [id],
    )
  ).rows.map((r: { object_key: string }) => r.object_key);
  await db().query("DELETE FROM jdatna.recipes WHERE id=$1", [id]);
  await removeObjects(keys);
}

/** الكاتب يحذف طبخته متى شاء. */
export async function deleteMyRecipe(user: SessionUser, id: string) {
  const recipe = await ownRecipe(user, id);
  await deleteRecipeRow(recipe.id);
  return { ok: true };
}

/** صورة الطبخة: المعتمدة للجميع، وغيرها لكاتبها ولمسؤول المكتبة. */
export async function recipeImage(id: string, user: SessionUser | null) {
  const row = (
    await db().query(
      `SELECT i.object_key,i.mime,r.status,r.user_id FROM jdatna.recipe_images i
       JOIN jdatna.recipes r ON r.id=i.recipe_id WHERE i.id=$1`,
      [z.uuid().parse(id)],
    )
  ).rows[0];
  if (
    !row ||
    !(
      row.status === "approved" ||
      user?.id === row.user_id ||
      can(user, "recipes")
    )
  )
    throw new HttpError(404, "الصورة غير موجودة");
  const data = await getPrivate(row.object_key);
  if (!data) throw new HttpError(404, "الصورة غير موجودة");
  return {
    data,
    mime: row.mime as string,
    public: row.status === "approved",
  };
}

function assertReviewer(user: SessionUser) {
  if (!can(user, "recipes"))
    throw new HttpError(403, "مراجعة الطبخات لمن أُعطي قسمها في الإدارة");
}

/** قائمة المراجعة: بانتظار المراجعة أولًا، ثم الأحدث. */
export async function adminRecipes(user: SessionUser, status: RecipeStatus) {
  assertReviewer(user);
  const rows = (
    await db().query(
      `${SELECT} WHERE r.status=$1 ORDER BY ${status === "pending" ? "r.created_at" : "r.updated_at DESC"} LIMIT 300`,
      [status],
    )
  ).rows as Row[];
  const counts = (
    await db().query(
      "SELECT status,count(*)::int AS n FROM jdatna.recipes GROUP BY status",
    )
  ).rows as { status: RecipeStatus; n: number }[];
  const { getCategories } = await import("./catalog");
  const { categoryLabel } = await import("../lib/category-label");
  const { suggestRecipeCategory } = await import("./recipe-categorize");
  const all = await getCategories();
  const uncategorized = Number(
    (
      await db().query(
        "SELECT count(*)::int AS n FROM jdatna.recipes WHERE category_id IS NULL",
      )
    ).rows[0].n,
  );
  return {
    recipes: rows.map((r) => ({
      ...shape(r),
      // اقتراح للطبخة بلا تصنيف، يظهر للإدارة لتعتمده أو تختار غيره.
      suggestedCategoryId: r.categoryId
        ? null
        : suggestRecipeCategory(r.title, all),
    })),
    counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) as Partial<
      Record<RecipeStatus, number>
    >,
    categories: all.map((c) => ({ id: c.id, label: categoryLabel(c, all) })),
    uncategorized,
  };
}

/**
 * الإدارة تصنّف أي طبخة بقسم من أقسام الموقع (طلب المالك 2026-12-20)، دون تغيير حالتها ولا إشعار كاتبها.
 */
export async function adminSetRecipeCategory(
  user: SessionUser,
  input: unknown,
) {
  assertReviewer(user);
  const v = z
    .object({
      id: z.uuid(),
      categoryId: z
        .string()
        .trim()
        .max(30)
        .nullish()
        .transform((x) => x || null),
    })
    .strict()
    .parse(input);
  await checkCategory(v.categoryId);
  const done = await db().query(
    "UPDATE jdatna.recipes SET category_id=$2,updated_at=now() WHERE id=$1",
    [v.id, v.categoryId],
  );
  if (!done.rowCount) throw new HttpError(404, "الطبخة غير موجودة");
  return { ok: true };
}

/**
 * «صنّف الطبخات الموجودة حسب أقسامها» (طلب المالك 2026-12-20): كل طبخة بلا تصنيف تأخذ القسم المقترح من اسمها،
 * وما لم يُعرف قسمه يبقى للتصنيف اليدوي. لا يمس طبخة لها تصنيف.
 */
export async function adminAutoCategorize(user: SessionUser) {
  assertReviewer(user);
  const { getCategories } = await import("./catalog");
  const { suggestRecipeCategory } = await import("./recipe-categorize");
  const categories = await getCategories();
  const rows = (
    await db().query(
      "SELECT id,title FROM jdatna.recipes WHERE category_id IS NULL ORDER BY created_at",
    )
  ).rows as { id: string; title: string }[];
  const done: { title: string; category: string }[] = [];
  const left: string[] = [];
  for (const r of rows) {
    const id = suggestRecipeCategory(r.title, categories);
    if (!id) {
      left.push(r.title);
      continue;
    }
    const updated = await db().query(
      "UPDATE jdatna.recipes SET category_id=$2,updated_at=now() WHERE id=$1 AND category_id IS NULL",
      [r.id, id],
    );
    if (updated.rowCount)
      done.push({
        title: r.title,
        category: categories.find((c) => c.id === id)?.name ?? id,
      });
  }
  return { done, left };
}

/** اعتماد الطبخة أو رفضها بسبب، أو حذفها. ويُبلَّغ كاتبها بالقرار. */
export async function reviewRecipe(user: SessionUser, input: unknown) {
  assertReviewer(user);
  const v = z
    .object({
      id: z.uuid(),
      action: z.enum(["approve", "reject", "delete"]),
      note: z.string().trim().max(300).default(""),
    })
    .strict()
    .parse(input);
  const row = (
    await db().query("SELECT user_id,title FROM jdatna.recipes WHERE id=$1", [
      v.id,
    ])
  ).rows[0] as { user_id: string; title: string } | undefined;
  if (!row) throw new HttpError(404, "الطبخة غير موجودة");
  const { handleAdminAlert } = await import("./admin-inbox");
  if (v.action === "delete") {
    await deleteRecipeRow(v.id);
    await handleAdminAlert("recipe:" + v.id, user, "حُذفت");
    return { ok: true };
  }
  if (v.action === "reject" && !v.note)
    throw new HttpError(400, "اكتب سبب الرفض ليعرفه الكاتب");
  await db().query(
    `UPDATE jdatna.recipes SET status=$2,review_note=$3,reviewed_by=$4,reviewed_at=now(),updated_at=now()
     WHERE id=$1`,
    [v.id, v.action === "approve" ? "approved" : "rejected", v.note, user.id],
  );
  dropTeaser();
  await handleAdminAlert(
    "recipe:" + v.id,
    user,
    v.action === "approve" ? "اعتُمدت" : "رُفضت: " + v.note,
  );
  try {
    const { notifyUser } = await import("./push");
    await notifyUser(row.user_id, {
      title: await msg(
        v.action === "approve" ? "msg.recipe.approved" : "msg.recipe.rejected",
      ),
      body: v.action === "approve" ? row.title : `${row.title}: ${v.note}`,
      url: `/recipes/${v.id}`,
      tag: "recipe-review",
    });
  } catch {}
  return { ok: true };
}

/** «أعجب {name} بطبختك «…»» لصاحب الطبخة؛ الوسم لكل عضو فلا يتكرر غير المقروء بالتراجع والإعادة. */
async function notifyRecipeLike(
  ownerId: string,
  recipeId: string,
  fan: SessionUser,
) {
  try {
    const { knownName } = await import("../lib/member-name");
    const { notifyUser } = await import("./push");
    const title = (
      await db().query("SELECT title FROM jdatna.recipes WHERE id=$1", [
        recipeId,
      ])
    ).rows[0]?.title as string | undefined;
    if (!title) return;
    const vars = { name: knownName(fan.name) || "عضو", title };
    await notifyUser(ownerId, {
      title: await msg("recipes.notify.likeTitle", vars),
      body: await msg("recipes.notify.like", vars),
      url: `/recipes/${recipeId}`,
      tag: `recipe-like-${recipeId}-${fan.id}`,
    });
  } catch {
    // الإشعار لا يُفشل الإعجاب.
  }
}

/**
 * عدّاد تنزيل الـ PDF أو المشاركة (طلب المالك 2026-12-20): لأي زائر، بحد لكل عنوان حتى لا يُضخَّم.
 */
export async function countRecipe(id: string, input: unknown, who: string) {
  const { kind } = z
    .object({ kind: z.enum(["pdf", "share"]) })
    .strict()
    .parse(input);
  if (!z.uuid().safeParse(id).success)
    throw new HttpError(404, await msg("x.err.recipes.notFound"));
  await rateLimit(`recipe-count:${kind}:${who}:${id}`, 5, 3600);
  const col = kind === "pdf" ? "pdf_downloads" : "shares";
  const row = (
    await db().query(
      `INSERT INTO jdatna.recipe_counters(recipe_id,${col})
       SELECT id,1 FROM jdatna.recipes WHERE id=$1 AND status='approved'
       ON CONFLICT (recipe_id) DO UPDATE SET ${col}=recipe_counters.${col}+1, updated_at=now()
       RETURNING pdf_downloads AS "pdfDownloads", shares`,
      [id],
    )
  ).rows[0] as { pdfDownloads: number; shares: number } | undefined;
  if (!row) throw new HttpError(404, await msg("x.err.recipes.notFound"));
  return row;
}
