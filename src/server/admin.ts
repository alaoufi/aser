import { compareRegions } from "../lib/regions";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { PoolClient } from "pg";
import type { SessionUser } from "../lib/types";
import { db, transaction } from "./db";
import { platformCountsSql } from "./activity";
import { getCategories, getCities } from "./catalog";
import { HttpError } from "./security";
import { canReparentCategory, sortCategoryTree } from "../lib/category-label";
import { can, isManager, type AdminPermission } from "../lib/permissions";
import type { Category } from "../lib/types";

/** المدير الكامل، أو مشرف يملك الصلاحية المطلوبة (بدونها: أي مشرف). */
export function assertAdmin(user: SessionUser, permission?: AdminPermission) {
  if (permission ? !can(user, permission) : !isManager(user))
    throw new HttpError(403, "لا تملك صلاحية الإدارة");
}
export const categorySchema = z.object({
  id: z.string().min(1).max(30).optional(),
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "الرابط المختصر أحرف إنجليزية صغيرة وأرقام وشرطات فقط",
    )
    // يُنشأ داخليًا من رقم القسم إن لم يُرسل، ولا يُعرض في الإدارة.
    .optional(),
  icon: z.string().trim().min(1).max(20),
  parentId: z.string().min(1).max(30).nullable().optional(),
});
export const locationSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("region"),
    name: z.string().trim().min(2).max(120),
  }),
  z.object({
    kind: z.literal("city"),
    name: z.string().trim().min(2).max(120),
    regionId: z.string().min(1).max(50),
  }),
  z.object({
    kind: z.literal("neighborhood"),
    name: z.string().trim().min(2).max(120),
    cityId: z.string().min(1).max(50),
  }),
]);
export const moderationSchema = z
  .object({
    id: z.uuid(),
    visible: z.boolean().optional(),
    featured: z.boolean().optional(),
    categoryIds: z.array(z.string().min(1).max(30)).min(1).max(100).optional(),
    /** حذف المنتج (أرشفة): يختفي من الموقع ومن الأسرة. */
    deleted: z.literal(true).optional(),
    reason: z.string().trim().min(5).max(2000),
  })
  .refine(
    (v) =>
      v.visible !== undefined ||
      v.featured !== undefined ||
      v.deleted !== undefined ||
      v.categoryIds !== undefined,
    { message: "حدد التعديل المطلوب" },
  );
export const reportSchema = z.object({
  id: z.uuid(),
  status: z.enum(["new", "reviewing", "resolved", "dismissed"]),
  reason: z.string().trim().min(5).max(2000),
});
async function audit(
  client: PoolClient,
  user: SessionUser,
  action: string,
  targetId: string | null,
  details: unknown,
) {
  await client.query(
    "INSERT INTO jdatna.admin_audit_logs(id,actor_id,action,target_id,details) VALUES($1,$2,$3,$4,$5)",
    [randomUUID(), user.id, action, targetId, JSON.stringify(details)],
  );
}
/**
 * منتجات القسم نفسه (لا فروعه) لنقلها إلى قسم آخر (طلب المالك 2026-12-20: «نقل المنتجات من تصنيف لآخر حتى
 * يتحرر القسم لحذفه، أو نقل المنتج إلى تصنيفه الصحيح»).
 */
export async function categoryProducts(user: SessionUser, id: string) {
  assertAdmin(user, "categories");
  return (
    await db().query(
      `SELECT x.id,x.name,COALESCE(p.trade_name,p.name) AS "producerName",x.visible
         FROM jdatna.product_categories pc
         JOIN jdatna.products x ON x.id=pc.product_id AND x.deleted_at IS NULL
         JOIN jdatna.producer_profiles p ON p.id=x.producer_id
        WHERE pc.category_id=$1 ORDER BY p.trade_name NULLS LAST,p.name,x.name LIMIT 500`,
      [String(id).slice(0, 30)],
    )
  ).rows as {
    id: string;
    name: string;
    producerName: string;
    visible: boolean;
  }[];
}

/**
 * نقل منتجات من قسم إلى آخر: كلها أو المختارة منها. المنتج يُفصل عن القسم القديم ويُربط بالجديد، ويُضاف
 * القسم الجديد لأقسام أسرته إن لم يكن فيها (المنتج لا يكون إلا في أقسام أسرته). أقسام الأسرة القديمة لا تُمس.
 */
export async function moveCategoryProducts(user: SessionUser, input: unknown) {
  assertAdmin(user, "categories");
  const v = z
    .object({
      from: z.string().min(1).max(30),
      to: z.string().min(1).max(30),
      productIds: z.array(z.uuid()).max(500).optional(),
    })
    .strict()
    .parse(input);
  if (v.from === v.to)
    throw new HttpError(400, "اختر قسمًا آخر غير القسم الحالي");
  return transaction(async (client) => {
    const names = (
      await client.query(
        "SELECT id,name FROM jdatna.categories WHERE id=ANY($1)",
        [[v.from, v.to]],
      )
    ).rows as { id: string; name: string }[];
    const fromName = names.find((n) => n.id === v.from)?.name;
    const toName = names.find((n) => n.id === v.to)?.name;
    if (!fromName || !toName) throw new HttpError(404, "القسم غير موجود");
    const products = (
      await client.query(
        `SELECT x.id,x.producer_id AS "producerId" FROM jdatna.product_categories pc
           JOIN jdatna.products x ON x.id=pc.product_id AND x.deleted_at IS NULL
          WHERE pc.category_id=$1 AND ($2::uuid[] IS NULL OR x.id=ANY($2::uuid[]))
          FOR UPDATE OF x`,
        [v.from, v.productIds ?? null],
      )
    ).rows as { id: string; producerId: string }[];
    if (!products.length)
      throw new HttpError(400, "لا توجد منتجات لنقلها من هذا القسم");
    const ids = products.map((p) => p.id);
    await client.query(
      `INSERT INTO jdatna.product_categories(product_id,category_id)
       SELECT unnest($1::uuid[]),$2 ON CONFLICT DO NOTHING`,
      [ids, v.to],
    );
    await client.query(
      "DELETE FROM jdatna.product_categories WHERE category_id=$2 AND product_id=ANY($1::uuid[])",
      [ids, v.from],
    );
    const families = [...new Set(products.map((p) => p.producerId))];
    const added =
      (
        await client.query(
          `INSERT INTO jdatna.producer_categories(producer_id,category_id)
           SELECT unnest($1::uuid[]),$2 ON CONFLICT DO NOTHING`,
          [families, v.to],
        )
      ).rowCount ?? 0;
    await client.query(
      "UPDATE jdatna.products SET updated_at=now() WHERE id=ANY($1::uuid[])",
      [ids],
    );
    await audit(client, user, "category.move", null, {
      from: v.from,
      to: v.to,
      products: ids,
      familiesAdded: added,
    });
    return { moved: ids.length, familiesAdded: added, fromName, toName };
  });
}

/** الأسر التي اختارت القسم، بعدد منتجاتها فيه (طلب المالك 2026-12-21: «نقل الأسر إلى القسم الجديد»). */
export async function categoryFamilies(user: SessionUser, id: string) {
  assertAdmin(user, "categories");
  return (
    await db().query(
      `SELECT p.id,COALESCE(p.trade_name,p.name) AS name,
         (SELECT count(*)::int FROM jdatna.product_categories pc JOIN jdatna.products x
            ON x.id=pc.product_id AND x.deleted_at IS NULL
          WHERE pc.category_id=$1 AND x.producer_id=p.id) AS products
         FROM jdatna.producer_categories f JOIN jdatna.producer_profiles p ON p.id=f.producer_id
        WHERE f.category_id=$1 ORDER BY p.trade_name NULLS LAST,p.name LIMIT 500`,
      [String(id).slice(0, 30)],
    )
  ).rows as { id: string; name: string; products: number }[];
}

/**
 * نقل اختيار الأسر من قسم إلى آخر (كلها أو المختارة): القسم الجديد يُضاف لأقسامها والقديم يُزال، ومنتجاتها
 * في القديم تنتقل معها (المنتج لا يكون إلا في أقسام أسرته). فيتحرر القسم للحذف.
 */
export async function moveCategoryFamilies(user: SessionUser, input: unknown) {
  assertAdmin(user, "categories");
  const v = z
    .object({
      from: z.string().min(1).max(30),
      to: z.string().min(1).max(30),
      producerIds: z.array(z.uuid()).max(500).optional(),
    })
    .strict()
    .parse(input);
  if (v.from === v.to)
    throw new HttpError(400, "اختر قسمًا آخر غير القسم الحالي");
  return transaction(async (client) => {
    const names = (
      await client.query(
        "SELECT id,name FROM jdatna.categories WHERE id=ANY($1)",
        [[v.from, v.to]],
      )
    ).rows as { id: string; name: string }[];
    const fromName = names.find((n) => n.id === v.from)?.name;
    const toName = names.find((n) => n.id === v.to)?.name;
    if (!fromName || !toName) throw new HttpError(404, "القسم غير موجود");
    const families = (
      await client.query(
        `SELECT producer_id AS id FROM jdatna.producer_categories
          WHERE category_id=$1 AND ($2::uuid[] IS NULL OR producer_id=ANY($2::uuid[]))
          FOR UPDATE`,
        [v.from, v.producerIds ?? null],
      )
    ).rows.map((r: { id: string }) => r.id);
    if (!families.length)
      throw new HttpError(400, "لا توجد أسر لنقلها من هذا القسم");
    await client.query(
      `INSERT INTO jdatna.producer_categories(producer_id,category_id)
       SELECT unnest($1::uuid[]),$2 ON CONFLICT DO NOTHING`,
      [families, v.to],
    );
    // منتجات هذه الأسر في القسم القديم تنتقل معها.
    const products = (
      await client.query(
        `SELECT pc.product_id AS id FROM jdatna.product_categories pc
           JOIN jdatna.products x ON x.id=pc.product_id
          WHERE pc.category_id=$1 AND x.producer_id=ANY($2::uuid[])`,
        [v.from, families],
      )
    ).rows.map((r: { id: string }) => r.id);
    if (products.length) {
      await client.query(
        `INSERT INTO jdatna.product_categories(product_id,category_id)
         SELECT unnest($1::uuid[]),$2 ON CONFLICT DO NOTHING`,
        [products, v.to],
      );
      await client.query(
        "DELETE FROM jdatna.product_categories WHERE category_id=$2 AND product_id=ANY($1::uuid[])",
        [products, v.from],
      );
    }
    await client.query(
      "DELETE FROM jdatna.producer_categories WHERE category_id=$2 AND producer_id=ANY($1::uuid[])",
      [families, v.from],
    );
    // صور مكتبة هذه الأسر في القسم القديم تنتقل معها (2026-12-21).
    const photos =
      (
        await client.query(
          "UPDATE jdatna.photo_library SET category_id=$2 WHERE category_id=$3 AND producer_id=ANY($1::uuid[])",
          [families, v.to, v.from],
        )
      ).rowCount ?? 0;
    await audit(client, user, "category.moveFamilies", null, {
      from: v.from,
      to: v.to,
      families,
      products: products.length,
      photos,
    });
    return {
      moved: families.length,
      products: products.length,
      photos,
      fromName,
      toName,
    };
  });
}

/**
 * ترتيب الأقسام بالأسهم (طلب المالك 2026-12-21): القسم يتبادل مكانه مع جاره بين أقسام المستوى نفسه، ويُحفظ
 * ترتيب المستوى كله أرقامًا متتالية، فيظهر بالترتيب نفسه في الرئيسية والبحث و«حسب القسم» والمكتبة.
 */
export async function moveCategoryOrder(user: SessionUser, input: unknown) {
  assertAdmin(user, "categories");
  const v = z
    .object({
      id: z.string().min(1).max(30),
      direction: z.enum(["up", "down"]),
    })
    .strict()
    .parse(input);
  return transaction(async (client) => {
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('jdatna.category.ids'))",
    );
    const all = (
      await client.query(
        'SELECT id,name,slug,icon,parent_id AS "parentId",sort_order AS "sortOrder" FROM jdatna.categories',
      )
    ).rows as Category[];
    const me = all.find((c) => c.id === v.id);
    if (!me) throw new HttpError(404, "القسم غير موجود");
    const siblings = sortCategoryTree(all).filter(
      (c) => (c.parentId ?? null) === (me.parentId ?? null),
    );
    const at = siblings.findIndex((c) => c.id === v.id);
    const to = v.direction === "up" ? at - 1 : at + 1;
    if (to < 0 || to >= siblings.length)
      return { ok: true, moved: false, name: me.name };
    [siblings[at], siblings[to]] = [siblings[to], siblings[at]];
    for (const [i, c] of siblings.entries())
      await client.query(
        "UPDATE jdatna.categories SET sort_order=$2 WHERE id=$1",
        [c.id, i + 1],
      );
    await audit(client, user, "category.order", null, {
      id: v.id,
      direction: v.direction,
    });
    return { ok: true, moved: true, name: me.name, position: to + 1 };
  });
}

export async function adminProducts(user: SessionUser) {
  assertAdmin(user, "products");
  return (
    await db().query(
      `SELECT x.id,x.product_no::int AS "productNo",x.name,x.status,x.visible,x.hidden_by AS "hiddenBy",x.featured,x.producer_id AS "producerId",COALESCE(p.trade_name,p.name) AS "producerName",p.slug AS "producerSlug",c.name AS "cityName",p.status AS "producerStatus",ARRAY(SELECT category_id FROM jdatna.product_categories WHERE product_id=x.id) AS "categoryIds" FROM jdatna.products x JOIN jdatna.producer_profiles p ON p.id=x.producer_id JOIN jdatna.cities c ON c.id=p.city_id WHERE x.deleted_at IS NULL ORDER BY x.created_at DESC LIMIT 200`,
    )
  ).rows;
}
export async function moderateProduct(user: SessionUser, input: unknown) {
  assertAdmin(user, "products");
  const value = moderationSchema.parse(input);
  return transaction(async (client) => {
    const product = (
      await client.query(
        "SELECT id FROM jdatna.products WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",
        [value.id],
      )
    ).rows[0];
    if (!product) throw new HttpError(404, "المنتج غير موجود");
    if (value.deleted) {
      await client.query(
        "UPDATE jdatna.products SET deleted_at=now(),visible=false,featured=false,hidden_by='admin',updated_at=now() WHERE id=$1",
        [value.id],
      );
      await client.query(
        "UPDATE jdatna.offers SET enabled=false,updated_at=now() WHERE product_id=$1",
        [value.id],
      );
      await audit(client, user, "product.delete", value.id, value);
      return { ok: true, deleted: true };
    }
    await client.query(
      // إخفاء الإدارة يُنسب لها، فلا تلغيه الأسرة.
      `UPDATE jdatna.products SET visible=COALESCE($2,visible),
         hidden_by=CASE WHEN $2::boolean IS NULL THEN hidden_by WHEN $2 THEN NULL ELSE 'admin' END,
         featured=COALESCE($3,featured),updated_at=now() WHERE id=$1 AND deleted_at IS NULL`,
      [value.id, value.visible ?? null, value.featured ?? null],
    );
    if (value.categoryIds) {
      await client.query(
        "DELETE FROM jdatna.product_categories WHERE product_id=$1",
        [value.id],
      );
      for (const category of new Set(value.categoryIds))
        await client.query(
          "INSERT INTO jdatna.product_categories(product_id,category_id) VALUES($1,$2)",
          [value.id, category],
        );
    }
    await audit(client, user, "product.moderate", value.id, value);
    return { ok: true };
  });
}
export type AdminCategory = Category & {
  productCount: number;
  childCount: number;
  familyCount: number;
  /**
   * «إحصائية الأقسام» (طلب المالك 2026-11-28): القسم مع أقسامه الفرعية كلها.
   * الأسر المسجلة فيه (غير المغلقة)، والمنتجات (غير المحذوفة)، والمعروض الآن
   * (ظاهر، غير «غير متوفر»، وأسرته معتمدة).
   */
  stats: { families: number; products: number; live: number };
};
export async function adminCategories(
  user: SessionUser,
): Promise<AdminCategory[]> {
  assertAdmin(user, "categories");
  const categories = await getCategories(true);
  const counts = new Map(
    (
      await db().query(
        `SELECT c.id,
          (SELECT count(*)::int FROM jdatna.product_categories x JOIN jdatna.products p ON p.id=x.product_id AND p.deleted_at IS NULL WHERE x.category_id=c.id) AS "productCount",
          (SELECT count(*)::int FROM jdatna.categories k WHERE k.parent_id=c.id) AS "childCount",
          (SELECT count(*)::int FROM jdatna.producer_categories f WHERE f.category_id=c.id) AS "familyCount"
        FROM jdatna.categories c`,
      )
    ).rows.map((r) => [r.id as string, r]),
  );
  // كل قسم مع فروعه (بأي عمق)، ثم العدّ بلا تكرار: الأسرة أو المنتج في قسمين فرعيين يُعدّ مرة.
  const stats = new Map(
    (
      await db().query(
        `WITH RECURSIVE tree AS (
           SELECT id AS root,id FROM jdatna.categories
           UNION ALL
           SELECT t.root,k.id FROM tree t JOIN jdatna.categories k ON k.parent_id=t.id)
         SELECT t.root AS id,
           (SELECT count(DISTINCT f.producer_id)::int FROM jdatna.producer_categories f
              JOIN jdatna.producer_profiles p ON p.id=f.producer_id AND p.status<>'closed'
              WHERE f.category_id=ANY(array_agg(t.id))) AS families,
           (SELECT count(DISTINCT x.product_id)::int FROM jdatna.product_categories x
              JOIN jdatna.products p ON p.id=x.product_id AND p.deleted_at IS NULL
              WHERE x.category_id=ANY(array_agg(t.id))) AS products,
           (SELECT count(DISTINCT x.product_id)::int FROM jdatna.product_categories x
              JOIN jdatna.products p ON p.id=x.product_id AND p.deleted_at IS NULL AND p.visible AND p.status<>'unavailable'
              JOIN jdatna.producer_profiles f ON f.id=p.producer_id AND f.status='approved'
              WHERE x.category_id=ANY(array_agg(t.id))) AS live
         FROM tree t GROUP BY t.root`,
      )
    ).rows.map((r) => [
      r.id as string,
      {
        families: r.families as number,
        products: r.products as number,
        live: r.live as number,
      },
    ]),
  );
  return categories.map((c) => ({
    ...c,
    productCount: counts.get(c.id)?.productCount ?? 0,
    childCount: counts.get(c.id)?.childCount ?? 0,
    familyCount: counts.get(c.id)?.familyCount ?? 0,
    stats: stats.get(c.id) ?? { families: 0, products: 0, live: 0 },
  }));
}
/** يحذف قسمًا فقط إذا لم يبقَ له منتجات ولا أقسام فرعية؛ واختيارات الأسر له تُزال معه. */
export async function deleteCategory(user: SessionUser, input: unknown) {
  assertAdmin(user, "categories");
  const { id, deleteProducts } = z
    .object({
      id: z.string().min(1).max(30),
      /** تأكيد المشرف حذف منتجات القسم معه (أغلب المنتجات وقتية لأيام). */
      deleteProducts: z.boolean().optional(),
    })
    .parse(input);
  return transaction(async (client) => {
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('jdatna.category.ids'))",
    );
    const row = (
      await client.query(
        "SELECT id,name FROM jdatna.categories WHERE id=$1 FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (!row) throw new HttpError(404, "القسم غير موجود");
    const children = Number(
      (
        await client.query(
          "SELECT count(*) AS n FROM jdatna.categories WHERE parent_id=$1",
          [id],
        )
      ).rows[0].n,
    );
    if (children)
      throw new HttpError(
        409,
        `لا يمكن حذف «${row.name}» وتحته ${children} قسم فرعي؛ احذفها أو انقلها أولًا.`,
      );
    // المنتجات القائمة فقط (المحذوفة سابقًا لا تمنع). القسم الذي عليه منتجات يحتاج تأكيدًا،
    // فيُحذف المنتج إن لم يبق له قسم آخر، ويُفصل عن القسم إن بقي له قسم.
    const active = (
      await client.query(
        `SELECT x.id,
           EXISTS(SELECT 1 FROM jdatna.product_categories o WHERE o.product_id=x.id AND o.category_id<>$1) AS kept,
           (CURRENT_DATE - x.created_at::date) AS age
         FROM jdatna.product_categories pc JOIN jdatna.products x ON x.id=pc.product_id AND x.deleted_at IS NULL
         WHERE pc.category_id=$1`,
        [id],
      )
    ).rows as { id: string; kept: boolean; age: number }[];
    const gone = active.filter((p) => !p.kept).map((p) => p.id);
    // كل ارتباطات القسم (بلاغ المالك 2026-12-21: «عند حذف القسم وضّح ما هي الارتباطات»؛ كانت صور مكتبة
    // الأسر تمنع الحذف بخطأ غير مفهوم). تُعرض كلها في تأكيد واحد بأثر الحذف على كل منها.
    const count = async (sql: string) =>
      Number((await client.query(sql, [id])).rows[0].n);
    const links = {
      families: await count(
        "SELECT count(*)::int AS n FROM jdatna.producer_categories WHERE category_id=$1",
      ),
      photos: await count(
        "SELECT count(*)::int AS n FROM jdatna.photo_library WHERE category_id=$1",
      ),
      requests: await count(
        "SELECT count(*)::int AS n FROM jdatna.customer_requests WHERE category_id=$1",
      ),
      recipes: await count(
        "SELECT count(*)::int AS n FROM jdatna.recipes WHERE category_id=$1",
      ),
      interests: await count(
        "SELECT count(*)::int AS n FROM jdatna.member_interests WHERE category_id=$1",
      ),
      words: await count(
        "SELECT count(*)::int AS n FROM jdatna.dialect_words WHERE target_kind='category' AND target=$1",
      ),
    };
    const lines = [
      active.length &&
        `• ${active.length} منتج (أحدثها ${Math.min(...active.map((p) => Number(p.age))) === 0 ? "اليوم" : `قبل ${Math.min(...active.map((p) => Number(p.age)))} يوم`}): يُحذف ${gone.length} منها، ويُفصل الباقي لأن له أقسامًا أخرى.`,
      links.families && `• ${links.families} أسرة اختارته: يُزال من أقسامها.`,
      links.photos &&
        `• ${links.photos} صورة في مكتبة صور الأسر: تبقى الصور بلا قسم.`,
      links.requests && `• ${links.requests} طلب عميل: يبقى الطلب بلا قسم.`,
      links.recipes && `• ${links.recipes} طبخة في المكتبة: تصير بلا تصنيف.`,
      links.interests && `• ${links.interests} اهتمام عضو بالقسم: يُزال.`,
      links.words &&
        `• ${links.words} كلمة في «اللهجة» تشير إليه: تعود «لم تُحدَّد».`,
    ].filter(Boolean) as string[];
    if (lines.length && !deleteProducts)
      throw new HttpError(
        409,
        `ارتباطات «${row.name}» قبل حذفه:\n${lines.join("\n")}\nلتفادي ذلك انقل المنتجات والأسر إلى قسم آخر أولًا. هل تريد الحذف؟`,
        {
          confirm: true,
          confirmWith: "deleteProducts",
          products: active.length,
          links,
        },
      );
    if (gone.length) {
      await client.query(
        "UPDATE jdatna.products SET deleted_at=now(),visible=false,featured=false,updated_at=now() WHERE id=ANY($1::uuid[])",
        [gone],
      );
      await client.query(
        "UPDATE jdatna.offers SET enabled=false,updated_at=now() WHERE product_id=ANY($1::uuid[])",
        [gone],
      );
    }
    await client.query(
      "DELETE FROM jdatna.product_categories WHERE category_id=$1",
      [id],
    );
    // الصور تبقى بلا قسم (كانت تمنع الحذف)، وكلمات اللهجة تعود «لم تُحدَّد». الطلبات والطبخات بلا قسم تلقائيًا.
    await client.query(
      "UPDATE jdatna.photo_library SET category_id=NULL WHERE category_id=$1",
      [id],
    );
    await client.query(
      "UPDATE jdatna.dialect_words SET status='learning',target_kind=NULL,target=NULL,updated_at=now() WHERE target_kind='category' AND target=$1",
      [id],
    );
    const families = (
      await client.query(
        "DELETE FROM jdatna.producer_categories WHERE category_id=$1",
        [id],
      )
    ).rowCount;
    await client.query("DELETE FROM jdatna.categories WHERE id=$1", [id]);
    await audit(client, user, "category.delete", null, {
      id,
      name: row.name,
      familyLinksRemoved: families,
      productsDeleted: gone.length,
      productsUnlinked: active.length - gone.length,
      links,
    });
    return { ok: true, familyLinksRemoved: families };
  });
}
export async function saveCategory(
  user: SessionUser,
  input: unknown,
  editing: boolean,
) {
  assertAdmin(user, "categories");
  const value = categorySchema.parse(input);
  if (editing && !value.id) throw new HttpError(400, "معرف التصنيف مطلوب");
  return transaction(async (client) => {
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('jdatna.category.ids'))",
    );
    let id = value.id;
    if (value.parentId !== undefined) {
      const all = (
        await client.query(
          'SELECT id,parent_id AS "parentId" FROM jdatna.categories',
        )
      ).rows as Category[];
      if (!canReparentCategory(all, editing ? id : undefined, value.parentId))
        throw new HttpError(
          400,
          "اختر قسمًا أبًا قائمًا دون دورة وبحد أقصى ثمانية مستويات",
        );
    }
    if (editing) {
      const result = await client.query(
        "UPDATE jdatna.categories SET name=$2,slug=COALESCE($3,slug),icon=$4,parent_id=CASE WHEN $6 THEN $5 ELSE parent_id END WHERE id=$1 RETURNING id",
        [
          id,
          value.name,
          value.slug ?? null,
          value.icon,
          value.parentId ?? null,
          value.parentId !== undefined,
        ],
      );
      if (!result.rowCount) throw new HttpError(404, "التصنيف غير موجود");
    } else {
      id = (
        await client.query(
          "SELECT (COALESCE(max(id::bigint),0)+1)::text AS id FROM jdatna.categories WHERE id~'^[0-9]+$'",
        )
      ).rows[0].id;
      await client.query(
        "INSERT INTO jdatna.categories(id,name,slug,icon,parent_id) VALUES($1,$2,$3,$4,$5)",
        [
          id,
          value.name,
          value.slug ?? `cat-${id}`,
          value.icon,
          value.parentId ?? null,
        ],
      );
    }
    await audit(
      client,
      user,
      editing ? "category.update" : "category.create",
      null,
      { ...value, id },
    );
    return { id: id! };
  });
}
export async function adminLocations(user: SessionUser) {
  assertAdmin(user, "locations");
  const [regions, cities, neighborhoods] = await Promise.all([
    db().query("SELECT id,name FROM jdatna.regions ORDER BY name LIMIT 100"),
    getCities(),
    db().query(
      'SELECT id,name,city_id AS "cityId" FROM jdatna.neighborhoods ORDER BY name LIMIT 1000',
    ),
  ]);
  return {
    regions: regions.rows.sort(compareRegions),
    cities,
    neighborhoods: neighborhoods.rows,
  };
}
export async function createLocation(user: SessionUser, input: unknown) {
  assertAdmin(user, "locations");
  const value = locationSchema.parse(input);
  return transaction(async (client) => {
    const id = randomUUID();
    if (value.kind === "region")
      await client.query("INSERT INTO jdatna.regions(id,name) VALUES($1,$2)", [
        id,
        value.name,
      ]);
    if (value.kind === "city")
      await client.query(
        "INSERT INTO jdatna.cities(id,name,region_id) VALUES($1,$2,$3)",
        [id, value.name, value.regionId],
      );
    if (value.kind === "neighborhood")
      await client.query(
        "INSERT INTO jdatna.neighborhoods(id,name,city_id) VALUES($1,$2,$3)",
        [id, value.name, value.cityId],
      );
    if (value.kind === "region")
      await client.query(
        "INSERT INTO jdatna.coverage_nodes(id,kind,name,region_id) VALUES($1,'region',$2,$3)",
        ["region:" + id, value.name, id],
      );
    if (value.kind === "city")
      await client.query(
        "INSERT INTO jdatna.coverage_nodes(id,kind,name,parent_id,region_id,city_id) VALUES($1,'city',$2,$3,$4,$5)",
        [
          "city:" + id,
          value.name,
          "region:" + value.regionId,
          value.regionId,
          id,
        ],
      );
    await audit(client, user, "location.create", null, { ...value, id });
    return { id };
  });
}
export async function adminReports(user: SessionUser) {
  assertAdmin(user, "reports");
  return (
    await db().query(
      `SELECT r.id,r.product_id AS "productId",r.producer_id AS "producerId",x.name AS "productName",COALESCE(p.trade_name,p.name) AS "producerName",r.reason,r.status,r.resolution_reason AS "reviewReason",r.created_at AS "createdAt",ru.name AS "reporterName",tu.name AS "reportedName",(tu.id=p.user_id) AS "reportedIsFamily" FROM jdatna.reports r LEFT JOIN jdatna.products x ON x.id=r.product_id LEFT JOIN jdatna.producer_profiles p ON p.id=COALESCE(r.producer_id,x.producer_id) LEFT JOIN jdatna.users ru ON ru.id=r.reporter_id LEFT JOIN jdatna.users tu ON tu.id=r.reported_user_id ORDER BY r.created_at DESC LIMIT 200`,
    )
  ).rows;
}
export async function resolveReport(user: SessionUser, input: unknown) {
  assertAdmin(user, "reports");
  const value = reportSchema.parse(input);
  return transaction(async (client) => {
    const result = await client.query(
      "UPDATE jdatna.reports SET status=$2,resolution_reason=$3,resolved_by=$4,updated_at=now() WHERE id=$1 RETURNING id",
      [value.id, value.status, value.reason, user.id],
    );
    if (!result.rowCount) throw new HttpError(404, "البلاغ غير موجود");
    await audit(client, user, "report.update", value.id, value);
    return { ok: true };
  }).then(async (ok) => {
    // حُلّ البلاغ أو رُفض: يُعلَّم في «صندوق الإشعارات» بمن راجعه وسببه.
    if (value.status === "resolved" || value.status === "dismissed") {
      const { handleAdminAlert } = await import("./admin-inbox");
      await handleAdminAlert(`report-${value.id}`, user, value.reason);
    }
    return ok;
  });
}
// ملخص لوحة الإدارة: أرقام تبدأ منها المراجعة اليومية.
export async function adminSummary(user: SessionUser) {
  assertAdmin(user);
  const row = (
    await db().query(
      `SELECT
        (SELECT count(*)::int FROM jdatna.producer_profiles WHERE status='pending') AS "familiesPending",
        -- الأسر الظاهرة والمنتجات المعروضة والطلبات المنفّذة بتعريف إحصائيات الموقع نفسه (9.18.4.9).
        ${platformCountsSql},
        (SELECT count(*)::int FROM jdatna.producer_profiles WHERE status='rejected') AS "familiesIncomplete",
        (SELECT count(*)::int FROM jdatna.reports WHERE status IN ('new','reviewing')) AS "reportsOpen",
        (SELECT count(*)::int FROM jdatna.order_requests WHERE created_at > now()-interval '24 hours') AS "ordersToday",
        (SELECT count(*)::int FROM jdatna.order_requests WHERE status='pending' AND created_at < now()-interval '24 hours') AS "ordersStale",
        -- الملغاة (قرار المالك 2026-11-27)، دون حسابات مراجعة المتاجر.
        (SELECT count(*)::int FROM jdatna.order_requests o WHERE o.status='cancelled'
           AND NOT EXISTS(SELECT 1 FROM jdatna.users u WHERE u.id=o.user_id AND u.review_account)) AS "ordersCancelled"`,
    )
  ).rows[0] as Record<string, number>;
  const { families, products, orders, ...rest } = row;
  return <Record<string, number>>{
    ...rest,
    familiesApproved: families,
    productsLive: products,
    ordersCompleted: orders,
  };
}
// متابعة الطلبات للإدارة: قراءة فقط، آخر 200 طلب مع اسم الأسرة المنتجة.
export async function adminOrders(user: SessionUser) {
  assertAdmin(user, "orders");
  return (
    await db().query(
      `SELECT o.id,o.status,o.snapshot->>'productName' AS "productName",COALESCE(p.trade_name,p.name) AS "producerName",p.slug AS "producerSlug",o.customer_name AS "customerName",o.phone,o.quantity,o.meal,o.start_date::text AS "startDate",o.created_at AS "createdAt",o.updated_at AS "updatedAt",
        (o.status='pending' AND o.created_at < now()-interval '24 hours') AS stale,p.review_only AS trial
       FROM jdatna.order_requests o JOIN jdatna.producer_profiles p ON p.id=o.producer_id
       ORDER BY (o.status='pending') DESC,o.created_at DESC LIMIT 200`,
    )
  ).rows;
}

/**
 * حذف طلب تجريبي لحسابات مراجعة المتجر ومتعلقاته (طلب المالك 2026-12-18). كان ترحيلًا فرفضته بوابة النشر
 * («لا يغيّر ترحيلٌ الطلبات القائمة»)، فصار زرًا يضغطه المدير العام بنفسه. لا يقبل إلا طلبات أسرة
 * «مراجعة المتجر» (review_only)، ويحذف تقييماته وإشعاراته وما يخصه في صندوق الإدارة ومحادثته، ويُسجَّل.
 */
export async function deleteTrialOrder(user: SessionUser, input: unknown) {
  if (user.role !== "admin")
    throw new HttpError(403, "حذف الطلب التجريبي للمدير العام فقط");
  const { id } = z.object({ id: z.uuid() }).strict().parse(input);
  return transaction(async (client) => {
    const order = (
      await client.query(
        `SELECT o.id,o.user_id,o.producer_id,o.snapshot->>'productName' AS product
         FROM jdatna.order_requests o JOIN jdatna.producer_profiles p ON p.id=o.producer_id
         WHERE o.id=$1 AND p.review_only FOR UPDATE OF o`,
        [id],
      )
    ).rows[0] as
      | { id: string; user_id: string; producer_id: string; product: string }
      | undefined;
    if (!order)
      throw new HttpError(404, "الطلب ليس طلبًا تجريبيًا لمراجعة المتجر");
    const conversations = (
      await client.query(
        "SELECT id::text FROM jdatna.conversations WHERE customer_id=$1 AND producer_id=$2",
        [order.user_id, order.producer_id],
      )
    ).rows.map((r) => r.id as string);
    const ids = [order.id, ...conversations];
    for (const table of ["notifications", "admin_inbox"])
      await client.query(
        `DELETE FROM jdatna.${table} t WHERE EXISTS (SELECT 1 FROM unnest($1::text[]) r(id)
           WHERE coalesce(t.tag,'') LIKE '%'||r.id||'%' OR coalesce(t.url,'') LIKE '%'||r.id||'%')`,
        [ids],
      );
    await client.query("DELETE FROM jdatna.ratings WHERE order_id=$1", [id]);
    // التنفيذ والمندوب والاستلام وبطاقات الطلب في المحادثة تُحذف معه (ON DELETE CASCADE).
    await client.query("DELETE FROM jdatna.order_requests WHERE id=$1", [id]);
    await client.query(
      "DELETE FROM jdatna.conversation_deletions WHERE conversation_id::text=ANY($1)",
      [conversations],
    );
    await client.query(
      "DELETE FROM jdatna.messages WHERE conversation_id::text=ANY($1)",
      [conversations],
    );
    await client.query(
      "DELETE FROM jdatna.conversations WHERE id::text=ANY($1)",
      [conversations],
    );
    await audit(client, user, "order.trial-delete", id, {
      product: order.product,
      conversations: conversations.length,
    });
    return { ok: true };
  });
}

/** إخفاء القسم أو إظهاره للزوار وللأسر، دون حذفه ولا فصل منتجاته. */
export async function setCategoryHidden(user: SessionUser, input: unknown) {
  assertAdmin(user, "categories");
  const { id, hidden } = z
    .object({ id: z.string().min(1).max(30), hidden: z.boolean() })
    .strict()
    .parse(input);
  return transaction(async (client) => {
    const r = await client.query(
      "UPDATE jdatna.categories SET hidden=$2 WHERE id=$1",
      [id, hidden],
    );
    if (!r.rowCount) throw new HttpError(404, "القسم غير موجود");
    await audit(
      client,
      user,
      hidden ? "category.hide" : "category.show",
      null,
      {
        id,
      },
    );
    return { id, hidden };
  });
}
