import { ratingAverageSql, ratingCountSql } from "./rating-sql";
import { countedOrderSql, listedFamilySql, listedProductSql } from "./activity";
import type { Category, City, Producer, Product, Filters } from "../lib/types";
import { mineConditions } from "./member-scope";
import { db, databaseConfigured } from "./db";
import { categories, cities } from "./constants";
import { notCookingTodaySql } from "./cooking-availability";
import { compareCities } from "../lib/regions";
import { sortCategoryTree } from "../lib/category-label";
/** الأقسام؛ المخفية من الإدارة لا تظهر للزوار ولا في اختيار الأسر، وتظهر للإدارة فقط. */
export async function getCategories(
  includeHidden = false,
): Promise<Category[]> {
  return databaseConfigured()
    ? sortCategoryTree(
        (
          await db().query(
            `SELECT id,name,slug,icon,parent_id AS "parentId",hidden,sort_order AS "sortOrder",(SELECT ci.frame FROM jdatna.category_identity ci WHERE ci.category_id=categories.id) AS frame FROM jdatna.categories${includeHidden ? "" : " WHERE NOT hidden"} ORDER BY length(COALESCE(parent_id,id)),COALESCE(parent_id,id),parent_id NULLS FIRST,id`,
          )
        ).rows,
      )
    : sortCategoryTree(categories);
}
/**
 * أقسام الواجهة العامة: كل قسم ظاهر في الإدارة يظهر فور إضافته في الرئيسية والبحث وكل القوائم، ولو فارغًا
 * (قرار المالك 2026-12-20: «أي إضافة أو تعديل يتحدث في أي مكان بالموقع»، بدل قرار 2026-11-09 بإخفاء الفارغ).
 * الإخفاء بزر «إخفاء» في الإدارة. ومع كل قسم عدد الأسر والمنتجات التي تصل للعميل (0 للفارغ).
 */
export async function publicCategories(region = ""): Promise<Category[]> {
  // بلا قاعدة بيانات (تجربة الواجهة): الأقسام الافتراضية نفسها بأعداد صفرية، كما مع القاعدة.
  if (!databaseConfigured())
    return (await getCategories()).map((c) => ({
      ...c,
      familyCount: 0,
      productCount: 0,
    }));
  const [all, used] = await Promise.all([
    getCategories(),
    // قسم فيه منتج قابل للطلب (غير «غير متوفر»)، وفي نطاق العميل إن حُدد: منطقته أو يُشحن للمملكة.
    db().query(
      `SELECT pc.category_id AS id,x.id AS product,x.producer_id AS family
       FROM jdatna.product_categories pc
       JOIN jdatna.products x ON x.id=pc.product_id AND x.visible=true AND x.deleted_at IS NULL AND x.status<>'unavailable'
       JOIN jdatna.producer_profiles p ON p.id=x.producer_id AND p.status='approved' AND NOT p.review_only
       WHERE EXISTS(SELECT 1 FROM jdatna.producer_categories f
         JOIN jdatna.producer_profiles fp ON fp.id=f.producer_id AND fp.status='approved' AND NOT fp.review_only
         WHERE f.category_id=pc.category_id)
         AND ($1='' OR x.delivery_scope='kingdom'
           OR EXISTS(SELECT 1 FROM jdatna.cities rc WHERE rc.id=p.city_id AND rc.region_id=$1))`,
      [region],
    ),
  ]);
  const rows = used.rows as { id: string; product: string; family: string }[];
  // عدد الأسر والمنتجات على كل قسم (طلب المالك 2026-11-29): القسم وفروعه، بلا تكرار، وبنفس شروط ظهوره.
  const parentOf = new Map(all.map((c) => [c.id, c.parentId ?? null]));
  const families = new Map<string, Set<string>>();
  const products = new Map<string, Set<string>>();
  for (const r of rows)
    for (const id of [r.id, parentOf.get(r.id)].filter(Boolean) as string[]) {
      if (!families.has(id)) families.set(id, new Set());
      if (!products.has(id)) products.set(id, new Set());
      families.get(id)!.add(r.family);
      products.get(id)!.add(r.product);
    }
  return all.map((c) => ({
    ...c,
    familyCount: families.get(c.id)?.size ?? 0,
    productCount: products.get(c.id)?.size ?? 0,
  }));
}
/**
 * المدن بالترتيب المتبع: الرياض ثم مكة المكرمة ثم المدينة المنورة…، وداخل كل منطقة مقرها أولًا.
 * كل قوائم المناطق والمدن في الموقع تُبنى من هذا الترتيب.
 */
export async function getCities(): Promise<City[]> {
  const list: City[] = databaseConfigured()
    ? (
        await db().query(
          'SELECT c.id,c.name,c.region_id AS "regionId",r.name AS "regionName" FROM jdatna.cities c JOIN jdatna.regions r ON r.id=c.region_id',
        )
      ).rows
    : [...cities];
  return list.sort(compareCities);
}
/**
 * المدن التي فيها عرض فعلي (خطة التحسين، صدق النطاق الجغرافي، 2026-12-15): مدينة أسرة ظاهرة لها منتج
 * معروض واحد على الأقل. قوائم البحث تعرض هذه أولًا، والبقية «قريبًا».
 */
export async function activeCityIds(): Promise<string[]> {
  if (!databaseConfigured()) return [];
  return (
    await db().query<{ id: string }>(
      `SELECT DISTINCT p.city_id AS id FROM jdatna.producer_profiles p
        WHERE ${listedFamilySql()} AND p.city_id IS NOT NULL
          AND EXISTS(SELECT 1 FROM jdatna.products x WHERE x.producer_id=p.id AND ${listedProductSql()})`,
    )
  ).rows.map((r) => r.id);
}
/**
 * «مرخّصة» / «تحتاج تجديد» (قرار المالك 2026-11-29): من آخر مستند غير مرفوض للأسرة بتاريخ انتهاء.
 * valid ما دام التاريخ اليوم أو بعده بتوقيت الرياض، وexpired بعده؛ وبلا مستند أو تاريخ: null.
 */
export function licenseSql(producer: string) {
  return `(SELECT CASE WHEN lv.document_expires_at >= (now() AT TIME ZONE 'Asia/Riyadh')::date THEN 'valid' ELSE 'expired' END
    FROM jdatna.producer_verifications lv WHERE lv.producer_id=${producer} AND lv.document_id IS NOT NULL
      AND lv.document_type<>'exception' AND lv.decision<>'rejected' AND lv.document_expires_at IS NOT NULL
    ORDER BY lv.created_at DESC LIMIT 1)`;
}
export const producerSelect = `SELECT ${notCookingTodaySql()} AS "notCookingToday",p.id,p.slug,p.created_at AS "createdAt",
(SELECT mu.member_no FROM jdatna.users mu WHERE mu.id=p.user_id) AS "memberNo",COALESCE(p.trade_name,p.name) AS name,p.description,p.city_id AS "cityId",
c.name AS "cityName",r.name AS "regionName",p.neighborhood,p.verified,(p.admin_verified_at IS NOT NULL) AS "adminVerified",
${licenseSql("p.id")} AS license,
${ratingAverageSql("family", "p.id")} AS "ratingAverage",
${ratingCountSql("family", "p.id")} AS "ratingCount",
(SELECT count(*)::int FROM jdatna.order_requests o WHERE o.producer_id=p.id AND ${countedOrderSql()}) AS "orderCount",
(SELECT count(*)::int FROM jdatna.products px WHERE px.producer_id=p.id AND px.visible AND px.deleted_at IS NULL) AS "productCount",
(SELECT json_build_object('palette',b.palette,'pattern',b.pattern,'effect',b.effect,'scale',b.scale) FROM jdatna.producer_brand b WHERE b.producer_id=p.id) AS brand,
CASE WHEN p.show_phone THEN p.phone END AS phone,
CASE WHEN p.show_location THEN p.pickup_location END AS "publicLocation",
CASE WHEN p.show_whatsapp THEN COALESCE(NULLIF(p.whatsapp,''),p.phone) END AS whatsapp,
p.delivery,p.pickup,(SELECT s.url FROM jdatna.producer_social_links s WHERE s.producer_id=p.id AND s.platform='website') AS website,
(SELECT k.id FROM jdatna.certificates k WHERE k.producer_id=p.id) AS "certificateId",p.logo_url AS "logoUrl",p.cover_url AS "coverUrl",
COALESCE((SELECT json_agg(json_build_object('platform',s.platform,'url',s.url))
 FROM jdatna.producer_social_links s WHERE s.producer_id=p.id AND s.platform<>'website'),'[]') AS "socialLinks",
COALESCE((SELECT json_agg(json_build_object('cityId',a.city_id,'cityName',ac.name,'fee',a.fee) ORDER BY ac.name)
 FROM jdatna.delivery_areas a JOIN jdatna.cities ac ON ac.id=a.city_id WHERE a.producer_id=p.id),'[]') AS "deliveryAreas",
(SELECT string_agg((CASE b.day WHEN 0 THEN 'الأحد' WHEN 1 THEN 'الاثنين' WHEN 2 THEN 'الثلاثاء'
 WHEN 3 THEN 'الأربعاء' WHEN 4 THEN 'الخميس' WHEN 5 THEN 'الجمعة' WHEN 6 THEN 'السبت' END)
 ||': '||to_char(b.opens,'HH24:MI')||' - '||to_char(b.closes,'HH24:MI'), E'\\n' ORDER BY b.day)
 FROM jdatna.business_hours b WHERE b.producer_id=p.id) AS "businessHours"
FROM jdatna.producer_profiles p JOIN jdatna.cities c ON c.id=p.city_id
JOIN jdatna.regions r ON r.id=c.region_id`;
export const productSelect = `SELECT ${notCookingTodaySql()} AS "notCookingToday",x.id,x.created_at AS "createdAt",x.product_no::int AS "productNo",x.producer_id AS "producerId",COALESCE(p.trade_name,p.name) AS "producerName",p.slug AS "producerSlug",c.name AS "cityName",x.name,x.description,x.price,x.unit,x.status,x.image_url AS "imageUrl",ARRAY(SELECT category_id FROM jdatna.product_categories WHERE product_id=x.id) AS "categoryIds",ARRAY(SELECT name FROM jdatna.product_allergens WHERE product_id=x.id) AS allergens,x.ingredients,x.storage,x.shelf_life AS "shelfLife",x.preparation_time AS "preparationTime",x.story,p.delivery,p.pickup,x.delivery_scope AS "deliveryScope",x.shipping_fee::float8 AS "shippingFee",(SELECT count(*)::int FROM jdatna.order_requests o WHERE o.product_id=x.id AND ${countedOrderSql()}) AS "orderCount",(SELECT count(*)::int FROM jdatna.product_likes l WHERE l.product_id=x.id) AS "likeCount",(SELECT json_build_object('palette',b.palette,'pattern',b.pattern,'effect',b.effect,'scale',b.scale) FROM jdatna.producer_brand b WHERE b.producer_id=x.producer_id) AS brand,
(SELECT min(pc.category_id) FROM jdatna.product_categories pc WHERE pc.product_id=x.id) AS "primaryCategory",
(SELECT ci.frame FROM jdatna.category_identity ci WHERE ci.category_id=(SELECT min(pc.category_id) FROM jdatna.product_categories pc WHERE pc.product_id=x.id)) AS frame FROM jdatna.products x JOIN jdatna.producer_profiles p ON p.id=x.producer_id JOIN jdatna.cities c ON c.id=p.city_id`;
export function mapProduct(row: Product): Product {
  return { ...row, price: row.price === null ? null : Number(row.price) };
}
// بحث عربي متسامح (طلب المالك 2026-12-18: «يتجاوز المتشابهات مثل أ/ا/إ، ي/ى»): يوحّد صور الألف
// والهمزات (أ إ آ ٱ ← ا، ؤ ← و، ئ ← ي، ء تُحذف)، والتاء المربوطة والهاء، والياء والألف المقصورة
// والياء والكاف الفارسيتين، والأرقام الهندية والفارسية، ويحذف التشكيل والتطويل.
const ARABIC_MARKS = /[ً-ْٰـء]/g;
const FROM = "أإآٱؤئةىیکگ٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹";
const TO = "ااااويهييكك01234567890123456789";
const FOLD = new Map([...FROM].map((ch, n) => [ch, TO[n]]));
const FOLD_RE = new RegExp(`[${FROM}]`, "g");
export function normalizeArabic(text: string) {
  // الطي قبل حذف التشكيل، بالترتيب نفسه في SQL.
  return text
    .toLowerCase()
    .replace(FOLD_RE, (ch) => FOLD.get(ch) ?? ch)
    .replace(ARABIC_MARKS, "");
}
export function searchWords(q?: string) {
  if (!q) return [];
  return (
    normalizeArabic(q.slice(0, 120))
      .split(/[\s،,]+/)
      .map((w) => (w.length > 4 && w.startsWith("ال") ? w.slice(2) : w))
      // «مرقوقه» تطابق «مرقوق» و«مرقوقة»: حذف الهاء/التاء الأخيرة للكلمات الطويلة.
      .map((w) => (w.length > 4 && w.endsWith("ه") ? w.slice(0, -1) : w))
      .filter((w) => w.length > 0)
      .slice(0, 6)
  );
}
/** الصيغة المطبَّعة لعمود نصي في SQL، مطابقة لـ`normalizeArabic`. */
export function normalized(column: string) {
  return `regexp_replace(translate(lower(${column}),'${FROM}','${TO}'),'[ً-ْٰـء]','','g')`;
}
function conditions(f: Filters, products: boolean) {
  const args: unknown[] = [];
  const where = [
    // أسرة مراجعة المتاجر لا تظهر في البحث والقوائم العامة.
    "p.status='approved' AND NOT p.review_only",
    // المحذوف لا يظهر ولو أُعيد إظهاره خطأً (فحص الفلاتر 2026-11-25).
    ...(products ? ["x.visible=true", "x.deleted_at IS NULL"] : []),
  ];
  const add = (sql: string, value: unknown) => {
    args.push(value);
    where.push(sql.replaceAll("?", () => "$" + args.length));
  };
  const anyWords: string[] = [];
  for (const word of searchWords(f.q)) {
    const fields = products
      ? [
          "x.name",
          "x.description",
          "coalesce(p.trade_name,p.name)",
          // المكونات أيضًا: من يبحث «هيل» أو «سمن» يجد الأطباق التي تحويه.
          "coalesce(x.ingredients,'')",
        ]
      : ["coalesce(p.trade_name,p.name)", "p.description"];
    const categoryMatch = products
      ? "EXISTS(SELECT 1 FROM jdatna.product_categories sc JOIN jdatna.categories cc ON cc.id=sc.category_id WHERE sc.product_id=x.id AND " +
        normalized("cc.name") +
        " LIKE ?)"
      : "EXISTS(SELECT 1 FROM jdatna.producer_categories sc JOIN jdatna.categories cc ON cc.id=sc.category_id WHERE sc.producer_id=p.id AND " +
        normalized("cc.name") +
        " LIKE ?)";
    const clause =
      "(" +
      fields.map((field) => normalized(field) + " LIKE ?").join(" OR ") +
      " OR " +
      categoryMatch +
      ")";
    const pattern = `%${word.replace(/[\\%_]/g, "\\$&")}%`;
    if (f.match === "any") {
      args.push(pattern);
      anyWords.push(clause.replaceAll("?", "$" + args.length));
    } else add(clause, pattern);
  }
  if (anyWords.length) where.push("(" + anyWords.join(" OR ") + ")");
  if (f.producer) add("p.slug=?", f.producer.slice(0, 200));
  if (f.region)
    add(
      "EXISTS(SELECT 1 FROM jdatna.cities rc WHERE rc.id=p.city_id AND rc.region_id=?)",
      f.region,
    );
  if (f.city) add("p.city_id=?", f.city);
  if (products && f.scope === "kingdom")
    where.push("x.delivery_scope='kingdom'");
  // الأسرة «تشحن لكل المناطق» إن كان نطاقها المملكة أو لها منتج منشور يُشحن للمملكة.
  if (!products && f.scope === "kingdom")
    where.push(
      "(p.delivery_scope='kingdom' OR EXISTS(SELECT 1 FROM jdatna.products k WHERE k.producer_id=p.id AND k.visible AND k.deleted_at IS NULL AND k.delivery_scope='kingdom' AND k.status<>'unavailable'))",
    );
  if (f.notRegion)
    add(
      "NOT EXISTS(SELECT 1 FROM jdatna.cities nr WHERE nr.id=p.city_id AND nr.region_id=?)",
      f.notRegion,
    );
  if (f.notCity) add("p.city_id<>?", f.notCity);
  if (f.category)
    add(
      products
        ? "EXISTS(SELECT 1 FROM jdatna.product_categories pc WHERE pc.product_id=x.id AND pc.category_id IN(WITH RECURSIVE descendants AS (SELECT id FROM jdatna.categories WHERE id=? UNION SELECT c.id FROM jdatna.categories c JOIN descendants d ON c.parent_id=d.id) SELECT id FROM descendants))"
        : "EXISTS(SELECT 1 FROM jdatna.producer_categories pc WHERE pc.producer_id=p.id AND pc.category_id IN(WITH RECURSIVE descendants AS (SELECT id FROM jdatna.categories WHERE id=? UNION SELECT c.id FROM jdatna.categories c JOIN descendants d ON c.parent_id=d.id) SELECT id FROM descendants))",
      f.category,
    );
  if (products && f.status) add("x.status=?", f.status);
  else if (products && f.include !== "all")
    where.push("x.status<>'unavailable'");
  if (products && f.status === "available")
    where.push(`NOT ${notCookingTodaySql()}`);
  mineConditions(f.mine, products, add);
  if (f.delivery === "true") where.push("p.delivery=true");
  if (f.delivery === "pickup") where.push("p.pickup=true");
  return { args, where: where.join(" AND ") };
}
export async function searchProducts(
  filters: Filters = {},
): Promise<Product[]> {
  if (!databaseConfigured()) return [];
  const { args, where } = conditions(filters, true);
  args.push((Math.max(1, Math.min(1000, Number(filters.page) || 1)) - 1) * 24);
  return (
    await db().query(
      `${productSelect} WHERE ${where} ORDER BY (x.status='available' AND NOT ${notCookingTodaySql()}) DESC,(x.status='preorder') DESC,x.featured DESC,x.created_at DESC,x.id LIMIT 24 OFFSET $${args.length}`,
      args,
    )
  ).rows.map(mapProduct);
}
/** عدد المنتجات المطابقة كلها (لا صفحة واحدة): للعدد الظاهر وللترقيم في «تصفح». */
export const PAGE_SIZE = 24;
export async function countProducts(filters: Filters = {}): Promise<number> {
  if (!databaseConfigured()) return 0;
  const { args, where } = conditions(filters, true);
  return (
    await db().query(
      `SELECT count(*)::int AS n FROM jdatna.products x JOIN jdatna.producer_profiles p ON p.id=x.producer_id WHERE ${where}`,
      args,
    )
  ).rows[0].n as number;
}
/**
 * أطباق «مائدة اليوم»: القابل للطلب في المنطقة (جاهز اليوم أو حسب الطلب)، بترتيب عشوائي
 * يتغير مع كل تحديث (قرار المالك 2026-11-28؛ كان الأكثر طلبًا أولًا).
 */
export async function todayProducts(
  filters: Pick<Filters, "region" | "city" | "mine"> = {},
  limit = 48,
): Promise<Product[]> {
  if (!databaseConfigured()) return [];
  const { args, where } = conditions(filters, true);
  args.push(Math.max(1, Math.min(200, limit)));
  // قرار المالك 2026-11-28 (يحل محل الترتيب العشوائي): الأحدث إضافةً أولًا، والفراغ يكمل من الأقدم النشطة.
  // المعروض: القابل للطلب فقط — جاهز والأسرة تطبخ اليوم، أو حسب الطلب. غير المتوفر والمخفي والأسرة
  // الموقوفة أو المخفية لا تظهر (الأسرة المعتمدة فقط، والمنتج الظاهر فقط، من conditions).
  return (
    await db().query(
      `${productSelect} WHERE ${where}
         AND ((x.status='available' AND NOT ${notCookingTodaySql()}) OR x.status='preorder')
       ORDER BY x.created_at DESC,x.id LIMIT $${args.length}`,
      args,
    )
  ).rows.map(mapProduct);
}
/**
 * آخر ١٢ منتجًا أُضيفت ولها صورة، لصحون أعلى الرئيسية (قرار المالك 2026-11-26):
 * الجديد يحل محل الأقدم. ظاهرة ومن أسر معتمدة فقط، من كل المناطق.
 */
export async function latestProducts(limit = 12): Promise<Product[]> {
  if (!databaseConfigured()) return [];
  const { args, where } = conditions({}, true);
  args.push(Math.max(1, Math.min(24, limit)));
  try {
    return (
      await db().query(
        `${productSelect} WHERE ${where} AND x.image_url IS NOT NULL AND x.image_url<>'' ORDER BY x.created_at DESC,x.id LIMIT $${args.length}`,
        args,
      )
    ).rows.map(mapProduct);
  } catch {
    return [];
  }
}
export async function searchProducers(
  filters: Filters = {},
): Promise<Producer[]> {
  if (!databaseConfigured()) return [];
  const { args, where } = conditions(filters, false);
  args.push((Math.max(1, Math.min(1000, Number(filters.page) || 1)) - 1) * 24);
  return (
    await db().query(
      `${producerSelect} WHERE ${where} ORDER BY p.created_at DESC,p.id LIMIT 24 OFFSET $${args.length}`,
      args,
    )
  ).rows;
}
export async function getProducer(slug: string): Promise<Producer | null> {
  if (!databaseConfigured()) return null;
  return (
    (
      await db().query(
        `${producerSelect} WHERE p.slug=$1 AND p.status='approved'`,
        [slug],
      )
    ).rows[0] ?? null
  );
}
export async function getProduct(id: string): Promise<Product | null> {
  if (!databaseConfigured() || !/^[a-f0-9-]{36}$/i.test(id)) return null;
  const row = (
    await db().query(
      `${productSelect} WHERE x.id=$1 AND x.visible=true AND x.deleted_at IS NULL AND p.status='approved'`,
      [id],
    )
  ).rows[0];
  return row ? mapProduct(row) : null;
}
export async function getProducerProducts(
  producerId: string,
): Promise<Product[]> {
  if (!databaseConfigured() || !/^[a-f0-9-]{36}$/i.test(producerId)) return [];
  return (
    await db().query(
      `${productSelect} WHERE p.id=$1 AND p.status='approved' AND x.visible=true AND x.deleted_at IS NULL ORDER BY x.created_at DESC,x.id LIMIT 100`,
      [producerId],
    )
  ).rows.map(mapProduct);
}

/** عدد منتجات الأسرة المعروضة للزوار (بلا حد القائمة). */
export async function countProducerProducts(producerId: string) {
  if (!databaseConfigured() || !/^[a-f0-9-]{36}$/i.test(producerId)) return 0;
  return (
    await db().query(
      "SELECT count(*)::int AS n FROM jdatna.products x JOIN jdatna.producer_profiles p ON p.id=x.producer_id WHERE p.id=$1 AND p.status='approved' AND x.visible=true AND x.deleted_at IS NULL",
      [producerId],
    )
  ).rows[0].n as number;
}

// قوائم التصفح: الأسر المعتمدة مع عدد منتجاتها المتاحة، وعدد المنتجات المتاحة لكل قسم.
export async function browseLists(f: { region?: string; city?: string } = {}) {
  if (!databaseConfigured())
    return {
      families: [] as BrowseFamily[],
      categoryCounts: {} as Record<string, number>,
    };
  const args: unknown[] = [];
  const place: string[] = [];
  if (f.region) {
    args.push(f.region);
    place.push(
      `EXISTS(SELECT 1 FROM jdatna.cities rc WHERE rc.id=p.city_id AND rc.region_id=$${args.length})`,
    );
  }
  if (f.city) {
    args.push(f.city);
    place.push(`p.city_id=$${args.length}`);
  }
  // ما يصل للعميل: منتجات أسر نطاقه، وما يُشحن لكل المناطق من غيرها. العدادات تطابق القوائم.
  const inPlace = place.length ? place.join(" AND ") : "true";
  const reach = place.length
    ? `(${inPlace} OR x.delivery_scope='kingdom')`
    : "true";
  const [families, counts] = await Promise.all([
    db().query(
      `SELECT p.slug,COALESCE(p.trade_name,p.name) AS name,c.name AS "cityName",
        count(x.id) FILTER (WHERE x.status<>'unavailable' AND ${reach})::int AS available
       FROM jdatna.producer_profiles p JOIN jdatna.cities c ON c.id=p.city_id
       LEFT JOIN jdatna.products x ON x.producer_id=p.id AND x.visible=true AND x.deleted_at IS NULL
       WHERE p.status='approved' AND NOT p.review_only
         AND (${inPlace} OR p.delivery_scope='kingdom' OR EXISTS(SELECT 1 FROM jdatna.products k
           WHERE k.producer_id=p.id AND k.visible AND k.deleted_at IS NULL AND k.delivery_scope='kingdom' AND k.status<>'unavailable'))
       GROUP BY p.id,c.name ORDER BY ${place.length ? `(${inPlace}) DESC,` : ""}available DESC,name LIMIT 300`,
      args,
    ),
    db().query(
      `SELECT pc.category_id AS id,count(DISTINCT x.id)::int AS n
       FROM jdatna.products x JOIN jdatna.producer_profiles p ON p.id=x.producer_id
       JOIN jdatna.product_categories pc ON pc.product_id=x.id
       WHERE p.status='approved' AND NOT p.review_only AND x.visible=true AND x.status<>'unavailable' AND ${reach}
       GROUP BY pc.category_id`,
      args,
    ),
  ]);
  return {
    families: families.rows as BrowseFamily[],
    categoryCounts: Object.fromEntries(
      counts.rows.map((r) => [r.id as string, r.n as number]),
    ) as Record<string, number>,
  };
}
export type BrowseFamily = {
  slug: string;
  name: string;
  cityName: string;
  available: number;
};

/**
 * صدق النطاق: ما يصل للعميل فقط. أولًا ما في منطقته (أو مدينته)، ثم ما يُشحن لكل المناطق
 * من خارجها، دون تكرار. بلا منطقة: الكل كما هو.
 */
export async function regionalProducts(
  filters: Filters,
  limit = 24,
): Promise<{ local: Product[]; nationwide: Product[] }> {
  if (!filters.region && !filters.city)
    return { local: await searchProducts(filters), nationwide: [] };
  const [local, nationwide] = await Promise.all([
    searchProducts(filters),
    searchProducts({
      ...filters,
      region: "",
      city: "",
      scope: "kingdom",
      notRegion: filters.city ? "" : filters.region,
      notCity: filters.city,
    }),
  ]);
  return {
    local: local.slice(0, limit),
    nationwide: nationwide.slice(0, limit),
  };
}
export async function regionalProducers(
  filters: Filters,
): Promise<{ local: Producer[]; nationwide: Producer[] }> {
  if (!filters.region && !filters.city)
    return { local: await searchProducers(filters), nationwide: [] };
  const [local, nationwide] = await Promise.all([
    searchProducers(filters),
    searchProducers({
      ...filters,
      region: "",
      city: "",
      scope: "kingdom",
      notRegion: filters.city ? "" : filters.region,
      notCity: filters.city,
    }),
  ]);
  return { local, nationwide };
}

/** هل المنتج معروض؟ استعلام خفيف قبل شاشة التحميل، لتبقى الصفحة غير الموجودة 404. */
export async function productExists(id: string) {
  if (!databaseConfigured() || !/^[a-f0-9-]{36}$/i.test(id)) return false;
  return Boolean(
    (
      await db().query(
        "SELECT 1 FROM jdatna.products x JOIN jdatna.producer_profiles p ON p.id=x.producer_id WHERE x.id=$1 AND x.visible=true AND x.deleted_at IS NULL AND p.status='approved'",
        [id],
      )
    ).rowCount,
  );
}
/** هل الأسرة معروضة؟ استعلام خفيف قبل شاشة التحميل، لتبقى الصفحة غير الموجودة 404. */
export async function producerExists(slug: string) {
  if (!databaseConfigured()) return false;
  return Boolean(
    (
      await db().query(
        "SELECT 1 FROM jdatna.producer_profiles WHERE slug=$1 AND status='approved'",
        [slug],
      )
    ).rowCount,
  );
}
