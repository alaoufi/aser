import { ratingAverageSql, ratingCountSql } from "./rating-sql";
import { msg } from "./messages";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { can, canAny } from "../lib/permissions";
import { db, transaction } from "./db";
import {
  HttpError,
  decryptDocument,
  encryptDocument,
  normalizePhone,
} from "./security";
import { normalizeNationalId } from "./validation";
import {
  alreadyApproved,
  courierApprovalTag,
  decisionNote,
  notifyApprovers,
  privateKey,
} from "./management";
import { NATIONALITIES } from "../lib/nationalities";

/**
 * المندوب: عضو يتفق مع الأسر المنتجة على توصيل طلبات زبائنها.
 * يسجّل بالاسم الحقيقي والجوال (حسابه المتحقق) ورقم الهوية وصورتها ونوع السيارة ومدينة العمل،
 * ويظهر للأسر في «المندوبين» بعد اعتماد الإدارة. الهوية رقمًا وصورةً للإدارة فقط.
 */
const price = z.number().min(0).max(99999).multipleOf(0.01).nullable();
const courierSchema = z
  .object({
    name: z.string().trim().min(2, "اكتب الاسم الحقيقي").max(120),
    nationalId: z.string().max(30),
    documentId: z.uuid({ error: "أرفق صورة الهوية" }),
    carType: z.string().trim().min(2, "اكتب نوع السيارة").max(80),
    nationality: z.enum(NATIONALITIES, { error: "اختر الجنسية" }),
    cityId: z.string().min(1, "اختر مدينة العمل").max(50),
    showPhone: z.boolean().default(true),
    showWhatsapp: z.boolean().default(true),
    /** سعر التوصيل داخل المدينة؛ فارغ = حسب الاتفاق مع الأسرة. */
    cityPrice: price.default(null),
    /** المراكز التابعة للمدينة التي يخدمها، ولكل مركز سعره (فارغ = بالاتفاق). */
    centers: z
      .array(z.object({ nodeId: z.string().min(1).max(200), price }).strict())
      .max(100)
      .default([]),
  })
  .strict();

/** رقم الهوية المشفّر؛ صف تالف لا يُسقط قائمة المندوبين كلها في الإدارة، بل يظهر رقمه فارغًا. */
const decryptId = (payload: Buffer | null) => {
  if (!payload) return "";
  try {
    return decryptDocument(payload, privateKey()).toString("utf8");
  } catch {
    return "";
  }
};

/** اسم الأسرة التي يتبعها المندوب الخاص (null للمندوب العام). */
const familyNameSql = `(SELECT COALESCE(fp.trade_name,fp.name) FROM jdatna.producer_profiles fp WHERE fp.id=k.family_id)`;

export async function ownCourier(user: SessionUser) {
  const row = (
    await db().query(
      `SELECT k.id,k.name,k.city_id AS "cityId",c.region_id AS "regionId",k.car_type AS "carType",k.nationality,k.document_id AS "documentId",
        k.show_phone AS "showPhone",k.show_whatsapp AS "showWhatsapp",k.status,k.review_reason AS "reviewReason",k.national_id_encrypted,
        k.active,k.city_price::float8 AS "cityPrice",${familyNameSql} AS "familyName",
        COALESCE((SELECT json_agg(json_build_object('nodeId',x.center_node_id,'price',x.price::float8)) FROM jdatna.courier_centers x WHERE x.courier_id=k.id),'[]') AS centers
       FROM jdatna.courier_profiles k JOIN jdatna.cities c ON c.id=k.city_id WHERE k.user_id=$1`,
      [user.id],
    )
  ).rows[0];
  if (!row) return null;
  const { national_id_encrypted: encrypted, ...rest } = row;
  return { ...rest, nationalId: decryptId(encrypted) };
}

/** المراكز التابعة لكل مدينة (من شجرة التغطية)، ليختار المندوب ما يخدمه منها. */
export async function centerOptions() {
  return (
    await db().query(
      `SELECT ct.city_id AS "cityId",n.id,n.name FROM jdatna.coverage_nodes n
       JOIN jdatna.coverage_nodes ct ON ct.id=n.parent_id AND ct.kind='city'
       WHERE n.kind='center' ORDER BY n.name`,
    )
  ).rows as { cityId: string; id: string; name: string }[];
}

/** «نشط الآن»: النشط يظهر للأسر، وغير النشط يختفي اسمه من «المندوبين». */
export async function setCourierActive(user: SessionUser, input: unknown) {
  const { active } = z.object({ active: z.boolean() }).strict().parse(input);
  const r = await db().query(
    "UPDATE jdatna.courier_profiles SET active=$2,updated_at=now() WHERE user_id=$1",
    [user.id, active],
  );
  if (!r.rowCount) throw new HttpError(404, "سجّل بيانات المندوب أولًا");
  return { active };
}

export async function saveCourier(user: SessionUser, input: unknown) {
  const value = courierSchema.parse(input);
  const nationalId = normalizeNationalId(value.nationalId);
  // صاحب الصلاحيات الإدارية يظهر في حسابه الشخصي «عميلًا»، ولا يصير مندوبًا بحسابه نفسه.
  if ((user.role !== "customer" && user.role !== "courier") || user.adminAccess)
    throw new HttpError(
      409,
      "هذا الحساب أسرة منتجة أو إدارة؛ سجّل المندوب بجوال آخر",
    );
  const saved = await transaction(async (client) => {
    // المندوب الخاص: بياناته تعدّلها أسرته، لا نموذج المندوب العام.
    const isPrivate = (
      await client.query(
        "SELECT 1 FROM jdatna.courier_profiles WHERE user_id=$1 AND family_id IS NOT NULL",
        [user.id],
      )
    ).rowCount;
    if (isPrivate)
      throw new HttpError(
        409,
        "أنت مندوب خاص لأسرة منتجة؛ بياناتك تعدّلها الأسرة التي سجّلتك",
      );
    const document = (
      await client.query(
        "SELECT type FROM jdatna.producer_documents WHERE id=$1 AND user_id=$2",
        [value.documentId, user.id],
      )
    ).rows[0];
    if (!document || document.type !== "national_id")
      throw new HttpError(400, "صورة الهوية غير صالحة؛ أرفقها من جديد");
    const city = (
      await client.query("SELECT 1 FROM jdatna.cities WHERE id=$1", [
        value.cityId,
      ])
    ).rowCount;
    if (!city) throw new HttpError(400, "اختر مدينة العمل");
    const existing = (
      await client.query(
        "SELECT id,status,name,document_id,national_id_encrypted FROM jdatna.courier_profiles WHERE user_id=$1 FOR UPDATE",
        [user.id],
      )
    ).rows[0];
    // تغيير الاسم أو الهوية يعيد المراجعة؛ تغيير السيارة أو المدينة أو ظهور الرقم لا يعيدها.
    const identityChanged =
      !existing ||
      existing.name !== value.name ||
      existing.document_id !== value.documentId ||
      decryptId(existing.national_id_encrypted) !== nationalId;
    const status =
      !existing || identityChanged || existing.status === "rejected"
        ? "pending"
        : (existing.status as string);
    const id = (existing?.id as string | undefined) ?? randomUUID();
    await client.query(
      `INSERT INTO jdatna.courier_profiles(id,user_id,name,city_id,car_type,document_id,national_id_encrypted,show_phone,show_whatsapp,status,nationality)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT(user_id) DO UPDATE SET name=EXCLUDED.name,city_id=EXCLUDED.city_id,car_type=EXCLUDED.car_type,nationality=EXCLUDED.nationality,
         document_id=EXCLUDED.document_id,national_id_encrypted=EXCLUDED.national_id_encrypted,
         show_phone=EXCLUDED.show_phone,show_whatsapp=EXCLUDED.show_whatsapp,status=EXCLUDED.status,updated_at=now()`,
      [
        id,
        user.id,
        value.name,
        value.cityId,
        value.carType,
        value.documentId,
        encryptDocument(Buffer.from(nationalId), privateKey()),
        value.showPhone,
        value.showWhatsapp,
        status,
        value.nationality,
      ],
    );
    // المراكز: التابعة لمدينة المندوب فقط، ولكل مركز سعره.
    const centerIds = [...new Set(value.centers.map((c) => c.nodeId))];
    const valid = (
      await client.query(
        `SELECT n.id FROM jdatna.coverage_nodes n JOIN jdatna.coverage_nodes ct ON ct.id=n.parent_id
         WHERE n.kind='center' AND ct.kind='city' AND ct.city_id=$1 AND n.id=ANY($2::text[])`,
        [value.cityId, centerIds],
      )
    ).rows.map((r) => r.id as string);
    if (valid.length !== centerIds.length)
      throw new HttpError(400, "اختر مراكز تابعة لمدينة عملك");
    await client.query(
      "UPDATE jdatna.courier_profiles SET city_price=$2 WHERE id=$1",
      [id, value.cityPrice],
    );
    await client.query(
      "DELETE FROM jdatna.courier_centers WHERE courier_id=$1",
      [id],
    );
    for (const c of value.centers.filter(
      (x, i, all) => all.findIndex((y) => y.nodeId === x.nodeId) === i,
    ))
      await client.query(
        "INSERT INTO jdatna.courier_centers(courier_id,center_node_id,price) VALUES($1,$2,$3)",
        [id, c.nodeId, c.price],
      );
    await client.query(
      "UPDATE jdatna.users SET role='courier' WHERE id=$1 AND role='customer'",
      [user.id],
    );
    return {
      id,
      status,
      newlyPending:
        status === "pending" && (!existing || existing.status !== "pending"),
    };
  });
  if (saved.newlyPending)
    void notifyApprovers(
      value.name,
      await msg("alert.courier.pending.body", { name: value.name }),
      await msg("alert.courier.pending.title"),
      "/admin/approvals",
      courierApprovalTag(saved.id),
    );
  return { id: saved.id, status: saved.status };
}

/**
 * «تجمع المندوبين»: للأسر المعتمدة والعملاء والإدارة.
 * الأسرة: مندوبها الخاص والعامون داخل تغطيتها. العميل: المندوبون العامون فقط (الخاص لأسرته وحدها).
 * الإدارة: الجميع. حساب المندوب لا يتصفح المندوبين.
 */
type BrowseScope = { family: string | null; publicOnly: boolean };
async function browseScope(user: SessionUser): Promise<BrowseScope> {
  const family = (
    await db().query(
      "SELECT id FROM jdatna.producer_profiles WHERE user_id=$1 AND status='approved'",
      [user.id],
    )
  ).rows[0];
  if (family) return { family: family.id as string, publicOnly: false };
  if (canAny(user, "approvals", "producers"))
    return { family: null, publicOnly: false };
  if (user.role === "courier")
    throw new HttpError(403, "تجمع المندوبين للعملاء والأسر المنتجة");
  return { family: null, publicOnly: true };
}

/**
 * مناطق الأسرة: مدينتها، وعُقد تغطيتها، وتفاصيل تغطيتها (المدينة أو المركز المسمّى فيها)،
 * ثم سلسلة الأسلاف لكل عقدة. $1 = معرّف ملف الأسرة (أو null للإدارة فتكون فارغة).
 */
const familyAreasCte = `WITH RECURSIVE fam(node) AS (
    SELECT 'city:'||p.city_id FROM jdatna.producer_profiles p WHERE p.id=$1::uuid
    UNION SELECT c.node_id FROM jdatna.producer_coverage c WHERE c.producer_id=$1::uuid
    UNION SELECT d.city_node_id FROM jdatna.producer_coverage_details d WHERE d.producer_id=$1::uuid AND d.center IS NULL
    UNION SELECT n.id FROM jdatna.producer_coverage_details d JOIN jdatna.coverage_nodes n
      ON n.parent_id=d.city_node_id AND n.kind='center' AND n.name=d.center
      WHERE d.producer_id=$1::uuid AND d.center IS NOT NULL
  ), up(origin,id,kind,parent_id) AS (
    SELECT f.node,n.id,n.kind,n.parent_id FROM fam f JOIN jdatna.coverage_nodes n ON n.id=f.node
    UNION ALL SELECT u.origin,n.id,n.kind,n.parent_id FROM up u JOIN jdatna.coverage_nodes n ON n.id=u.parent_id
  ), origins AS (SELECT origin,bool_or(kind='center') AS in_center FROM up GROUP BY origin)`;

/**
 * يظهر المندوب للأسرة إذا وقعت إحدى مناطقها داخل مدينته (لا داخل مركز)،
 * أو في أحد المراكز التي يخدمها، أو كانت منطقة أعلى (منطقة/محافظة) تضم مدينته.
 */
const courierInFamilyArea = `(
    EXISTS (SELECT 1 FROM up u JOIN origins o ON o.origin=u.origin WHERE u.id='city:'||k.city_id AND NOT o.in_center)
    OR EXISTS (SELECT 1 FROM jdatna.courier_centers x JOIN up u ON u.id=x.center_node_id WHERE x.courier_id=k.id)
    OR EXISTS (SELECT 1 FROM jdatna.coverage_nodes cn LEFT JOIN jdatna.coverage_nodes g ON g.id=cn.parent_id
      WHERE cn.id='city:'||k.city_id AND (cn.parent_id IN (SELECT node FROM fam) OR g.parent_id IN (SELECT node FROM fam)))
  )`;

export type CourierCard = {
  id: string;
  userId: string;
  name: string;
  carType: string;
  cityName: string;
  regionName: string;
  phone: string | null;
  whatsapp: string | null;
  /** داخل المدينة؛ null = حسب الاتفاق. */
  cityPrice: number | null;
  centers: { name: string; price: number | null }[];
  ratingAverage: number | null;
  ratingCount: number;
  /** المندوب الخاص: اسم أسرته؛ null للمندوب العام. */
  familyName: string | null;
};

export async function listCouriers(
  user: SessionUser,
  filters: { region?: string; city?: string; courierUserId?: string },
): Promise<CourierCard[]> {
  const { family, publicOnly } = await browseScope(user);
  const args: unknown[] = [family];
  // غير النشط يختفي اسمه من القائمة.
  const where = [
    "k.status='approved'",
    "k.active",
    "u.suspended_at IS NULL",
    "u.deleted_at IS NULL",
  ];
  // المندوب الخاص يظهر لأسرته فقط (دون شرط التغطية)، والعام حسب تغطية الأسرة.
  if (family)
    where.push(
      `(k.family_id=$1::uuid OR (k.family_id IS NULL AND ${courierInFamilyArea}))`,
    );
  if (publicOnly) where.push("k.family_id IS NULL");
  if (filters.courierUserId) {
    args.push(filters.courierUserId);
    where.push(`k.user_id=$${args.length}`);
  }
  if (filters.city) {
    args.push(filters.city);
    where.push(`k.city_id=$${args.length}`);
  } else if (filters.region) {
    args.push(filters.region);
    where.push(`c.region_id=$${args.length}`);
  }
  return (
    await db().query(
      `${familyAreasCte}
       SELECT k.id,k.user_id AS "userId",k.name,k.car_type AS "carType",c.name AS "cityName",r.name AS "regionName",
         CASE WHEN k.show_phone THEN u.phone END AS phone,
         CASE WHEN k.show_whatsapp THEN u.phone END AS whatsapp,
         k.city_price::float8 AS "cityPrice",${familyNameSql} AS "familyName",
         ${ratingAverageSql("courier", "k.user_id")} AS "ratingAverage",
         ${ratingCountSql("courier", "k.user_id")} AS "ratingCount",
         COALESCE((SELECT json_agg(json_build_object('name',n.name,'price',x.price::float8) ORDER BY n.name)
           FROM jdatna.courier_centers x JOIN jdatna.coverage_nodes n ON n.id=x.center_node_id WHERE x.courier_id=k.id),'[]') AS centers
       FROM jdatna.courier_profiles k
       JOIN jdatna.users u ON u.id=k.user_id
       JOIN jdatna.cities c ON c.id=k.city_id
       JOIN jdatna.regions r ON r.id=c.region_id
       WHERE ${where.join(" AND ")}
       ORDER BY k.approved_at DESC NULLS LAST LIMIT 200`,
      args,
    )
  ).rows;
}

/**
 * الأسرة تسند طلب توصيل لمندوب متاح في تغطيتها، فيصله موقع الاستلام (موقع الأسرة)
 * وموقع التوصيل (الموقع الذي أرسله العميل في طلبه). الإسناد في جدول مستقل عن الطلبات.
 */
export async function assignOrderCourier(user: SessionUser, input: unknown) {
  const value = z
    .object({
      orderId: z.uuid(),
      courierUserId: z.uuid(),
      pickupLocation: z
        .string()
        .trim()
        .min(5, "اكتب موقع الاستلام أو رابط الخريطة")
        .max(1000),
    })
    .strict()
    .parse(input);
  const order = (
    await db().query(
      `SELECT o.id,o.status,COALESCE(p.trade_name,p.name) AS family,f.method,o.snapshot->>'productName' AS product,
         oc.assigned_by=o.user_id AS "customerChose"
       FROM jdatna.order_requests o JOIN jdatna.producer_profiles p ON p.id=o.producer_id
       LEFT JOIN jdatna.order_fulfillment f ON f.order_id=o.id
       LEFT JOIN jdatna.order_couriers oc ON oc.order_id=o.id
       WHERE o.id=$1 AND p.user_id=$2 AND p.status='approved'`,
      [value.orderId, user.id],
    )
  ).rows[0];
  if (!order) throw new HttpError(404, "الطلب غير موجود");
  // العميل اختار مندوبه بنفسه: لا تُغيّره الأسرة.
  if (order.customerChose)
    throw new HttpError(409, "اختار العميل مندوبًا لتوصيل هذا الطلب بنفسه");
  if (order.method !== "delivery")
    throw new HttpError(409, "هذا الطلب استلام مباشر وليس توصيلًا");
  if (!["accepted", "preparing", "ready"].includes(order.status))
    throw new HttpError(409, "أسند المندوب بعد قبول الطلب وقبل اكتماله");
  const courier = (
    await listCouriers(user, { courierUserId: value.courierUserId })
  )[0];
  if (!courier) throw new HttpError(400, "المندوب غير متاح في تغطيتك الآن");
  const saved = await db().query(
    `INSERT INTO jdatna.order_couriers(order_id,courier_user_id,pickup_location,assigned_by) VALUES($1,$2,$3,$4)
     ON CONFLICT(order_id) DO UPDATE SET courier_user_id=EXCLUDED.courier_user_id,pickup_location=EXCLUDED.pickup_location,
       assigned_by=EXCLUDED.assigned_by,assigned_at=now()
     WHERE jdatna.order_couriers.status='assigned'`,
    [order.id, value.courierUserId, value.pickupLocation, user.id],
  );
  if (!saved.rowCount) throw new HttpError(409, "تم توصيل هذا الطلب");
  const { notifyUser } = await import("./push");
  void notifyUser(value.courierUserId, {
    title: await msg("msg.courier.assigned.title"),
    body: await msg("msg.courier.assigned.body", {
      family: order.family,
      product: order.product ?? "طلب",
    }),
    url: "/courier",
    tag: `delivery-${order.id}`,
  });
  return { orderId: order.id as string, courierName: courier.name };
}

/**
 * العميل لم يتفق مع الأسرة على التوصيل: يختار من «تجمع المندوبين» مندوبًا عامًا لطلبه
 * (طلب توصيل مقبول لم يكتمل)، فيصل المندوب إشعار بموقع الاستلام (موقع الأسرة) وموقع العميل،
 * وتعرف الأسرة أن مندوب العميل سيستلم منها. للعميل تغيير اختياره قبل التوصيل؛ ولا يغيّر مندوبًا أسندته الأسرة.
 */
export async function customerChooseCourier(user: SessionUser, input: unknown) {
  const value = z
    .object({ orderId: z.uuid(), courierUserId: z.uuid() })
    .strict()
    .parse(input);
  const order = (
    await db().query(
      `SELECT o.id,o.status,o.user_id AS "customerId",p.user_id AS "familyUserId",COALESCE(p.trade_name,p.name) AS family,
         f.method,o.snapshot->>'productName' AS product,p.pickup_location AS "familyPickup",
         oc.assigned_by AS "assignedBy",oc.status AS "courierStatus"
       FROM jdatna.order_requests o JOIN jdatna.producer_profiles p ON p.id=o.producer_id
       LEFT JOIN jdatna.order_fulfillment f ON f.order_id=o.id
       LEFT JOIN jdatna.order_couriers oc ON oc.order_id=o.id
       WHERE o.id=$1 AND o.user_id=$2`,
      [value.orderId, user.id],
    )
  ).rows[0];
  if (!order) throw new HttpError(404, "الطلب غير موجود");
  if (order.method !== "delivery")
    throw new HttpError(409, "هذا الطلب استلام مباشر وليس توصيلًا");
  if (!["accepted", "preparing", "ready"].includes(order.status))
    throw new HttpError(
      409,
      "اختر المندوب بعد أن تقبل الأسرة طلبك وقبل اكتماله",
    );
  if (order.courierStatus === "delivered")
    throw new HttpError(409, "تم توصيل هذا الطلب");
  if (order.assignedBy && order.assignedBy !== user.id)
    throw new HttpError(409, "أسندت الأسرة توصيل طلبك لمندوب");
  const courier = (
    await listCouriers(user, { courierUserId: value.courierUserId })
  )[0];
  if (!courier || courier.familyName)
    throw new HttpError(400, "المندوب غير متاح الآن");
  const pickup =
    order.familyPickup && String(order.familyPickup).trim().length >= 5
      ? String(order.familyPickup).slice(0, 1000)
      : await (
          await import("./messages")
        ).msg("msg.courier.pickupDefault", {
          family: order.family,
        });
  const saved = await db().query(
    `INSERT INTO jdatna.order_couriers(order_id,courier_user_id,pickup_location,assigned_by) VALUES($1,$2,$3,$4)
     ON CONFLICT(order_id) DO UPDATE SET courier_user_id=EXCLUDED.courier_user_id,pickup_location=EXCLUDED.pickup_location,assigned_at=now()
     WHERE jdatna.order_couriers.status='assigned' AND jdatna.order_couriers.assigned_by=$4`,
    [order.id, value.courierUserId, pickup, user.id],
  );
  if (!saved.rowCount)
    throw new HttpError(409, "تغيّر توصيل هذا الطلب، حدّث الصفحة");
  const { notifyUser } = await import("./push");
  void notifyUser(value.courierUserId, {
    title: await msg("msg.courier.assigned.title"),
    body: await msg("msg.courier.chosen.body", {
      product: order.product ?? "طلبه",
      family: order.family,
    }),
    url: "/courier",
    tag: `delivery-${order.id}`,
  });
  void notifyUser(order.familyUserId, {
    title: await msg("msg.courier.toFamily.title"),
    body: await msg("msg.courier.toFamily.body", {
      courier: courier.name,
      product: order.product ?? "طلبه",
    }),
    url: "/dashboard/orders",
    tag: `courier-${order.id}`,
  });
  return { orderId: order.id as string, courierName: courier.name };
}

/**
 * الأسرة ترسل موقع الاستلام لمندوب اختاره العميل (لا تغيّر المندوب)، فيصله مع إشعار.
 */
export async function setCourierPickup(user: SessionUser, input: unknown) {
  const value = z
    .object({
      orderId: z.uuid(),
      pickupLocation: z
        .string()
        .trim()
        .min(5, "اكتب موقع الاستلام أو رابط الخريطة")
        .max(1000),
    })
    .strict()
    .parse(input);
  const row = (
    await db().query(
      `UPDATE jdatna.order_couriers oc SET pickup_location=$3
       FROM jdatna.order_requests o JOIN jdatna.producer_profiles p ON p.id=o.producer_id
       WHERE oc.order_id=$1 AND o.id=oc.order_id AND p.user_id=$2 AND oc.status='assigned'
       RETURNING oc.courier_user_id AS "courierUserId",COALESCE(p.trade_name,p.name) AS family,o.snapshot->>'productName' AS product`,
      [value.orderId, user.id, value.pickupLocation],
    )
  ).rows[0];
  if (!row) throw new HttpError(404, "لا يوجد مندوب لهذا الطلب الآن");
  const { notifyUser } = await import("./push");
  void notifyUser(row.courierUserId, {
    title: await msg("msg.courier.pickup.title"),
    body: await msg("msg.courier.pickup.body", {
      family: row.family,
      product: row.product ?? "الطلب",
    }),
    url: "/courier",
    tag: `pickup-${value.orderId}`,
  });
  return { orderId: value.orderId, pickupLocation: value.pickupLocation };
}

/** «طلبات التوصيل» عند المندوب: موقع الأسرة للاستلام وموقع العميل للتوصيل. */
export async function courierDeliveries(user: SessionUser) {
  return (
    await db().query(
      `SELECT oc.order_id AS "orderId",oc.status,oc.assigned_at AS "assignedAt",oc.delivered_at AS "deliveredAt",
         o.snapshot->>'productName' AS product,o.quantity,o.start_date::text AS "startDate",o.status AS "orderStatus",
         COALESCE(p.trade_name,p.name) AS family,p.phone AS "familyPhone",oc.pickup_location AS "pickupLocation",
         o.customer_name AS "customerName",o.phone AS "customerPhone",f.location AS "deliveryLocation",
         oc.assigned_by=o.user_id AS "byCustomer"
       FROM jdatna.order_couriers oc
       JOIN jdatna.order_requests o ON o.id=oc.order_id
       JOIN jdatna.producer_profiles p ON p.id=o.producer_id
       LEFT JOIN jdatna.order_fulfillment f ON f.order_id=o.id
       WHERE oc.courier_user_id=$1 AND o.status NOT IN ('declined','cancelled')
       ORDER BY (oc.status='assigned') DESC,oc.assigned_at DESC LIMIT 100`,
      [user.id],
    )
  ).rows;
}

/** المندوب يؤكد «تم التوصيل»، فيصل إشعار للأسرة. */
export async function markCourierDelivered(user: SessionUser, input: unknown) {
  const { orderId } = z.object({ orderId: z.uuid() }).strict().parse(input);
  const row = (
    await db().query(
      `UPDATE jdatna.order_couriers oc SET status='delivered',delivered_at=now()
       FROM jdatna.order_requests o JOIN jdatna.producer_profiles p ON p.id=o.producer_id
       WHERE oc.order_id=$1 AND oc.courier_user_id=$2 AND oc.status='assigned' AND o.id=oc.order_id
       RETURNING p.user_id AS "familyUserId",o.snapshot->>'productName' AS product`,
      [orderId, user.id],
    )
  ).rows[0];
  if (!row) throw new HttpError(404, "طلب التوصيل غير موجود");
  const { notifyUser } = await import("./push");
  void notifyUser(row.familyUserId, {
    title: await msg("msg.courier.delivered.title"),
    body: await msg("msg.courier.delivered.body", {
      product: row.product ?? "الطلب",
    }),
    url: "/dashboard/orders",
    tag: `delivered-${orderId}`,
  });
  return { orderId, status: "delivered" };
}

/** الإدارة: المندوبون بانتظار الاعتماد وغيرهم، مع رقم الهوية وصورتها (للمراجعة فقط). */
export async function adminCouriers(user: SessionUser) {
  if (!canAny(user, "approvals", "producers"))
    throw new HttpError(403, "لا تملك صلاحية المراجعة");
  const rows = (
    await db().query(
      `SELECT k.id,k.user_id AS "userId",k.name,u.phone,k.car_type AS "carType",k.nationality,c.name AS "cityName",
         k.document_id AS "documentId",k.status,k.review_reason AS "reviewReason",k.created_at AS "createdAt",k.national_id_encrypted,
         ${familyNameSql} AS "familyName"
       FROM jdatna.courier_profiles k JOIN jdatna.users u ON u.id=k.user_id JOIN jdatna.cities c ON c.id=k.city_id
       ORDER BY (k.status='pending') DESC,k.created_at DESC LIMIT 200`,
    )
  ).rows;
  return rows.map(({ national_id_encrypted: encrypted, ...rest }) => ({
    ...rest,
    nationalId: decryptId(encrypted),
  }));
}

export async function reviewCourier(
  user: SessionUser,
  id: string,
  input: unknown,
) {
  if (!canAny(user, "approvals", "producers"))
    throw new HttpError(403, "لا تملك صلاحية المراجعة");
  const value = z
    .object({
      decision: z.enum(["approved", "rejected", "suspended"]),
      // الملاحظة اختيارية عند الاعتماد، ولازمة عند الرفض أو الإيقاف.
      reason: z.string().trim().max(2000).default(""),
    })
    .strict()
    .refine((x) => x.decision === "approved" || x.reason.length >= 5, {
      message: "اكتب للمندوب سبب القرار (خمسة أحرف على الأقل)",
      path: ["reason"],
    })
    .parse(input);
  const result = await transaction(async (client) => {
    const courier = (
      await client.query(
        "SELECT id,user_id,status,approved_at FROM jdatna.courier_profiles WHERE id=$1 FOR UPDATE",
        [z.uuid().parse(id)],
      )
    ).rows[0];
    if (!courier) throw new HttpError(404, "المندوب غير موجود");
    // المدير الكامل صلاحياته مطلقة؛ المشرف المحدود لا يراجع حسابه.
    if (courier.user_id === user.id && user.role !== "admin")
      throw new HttpError(403, "لا يمكن مراجعة حسابك بنفسك");
    // لا يتكرر الاعتماد (قرار المالك 2026-12-07): يظهر من اعتمده ومتى.
    if (value.decision === "approved" && courier.status === "approved")
      throw new HttpError(
        409,
        await alreadyApproved(
          client,
          "approval.already.courier",
          `SELECT u.name,COALESCE(k.approved_at,k.updated_at) AS at FROM jdatna.courier_profiles k LEFT JOIN jdatna.users u ON u.id=k.reviewer_id WHERE k.id=$1`,
          courier.id,
        ),
      );
    await client.query(
      `UPDATE jdatna.courier_profiles SET status=$2,review_reason=$3,reviewer_id=$4,updated_at=now(),
         approved_at=CASE WHEN $2='approved' THEN COALESCE(approved_at,now()) ELSE approved_at END WHERE id=$1`,
      [courier.id, value.decision, value.reason || null, user.id],
    );
    await client.query(
      "INSERT INTO jdatna.admin_audit_logs(id,actor_id,action,target_id,details) VALUES($1,$2,$3,$4,$5)",
      [
        randomUUID(),
        user.id,
        "courier.review",
        courier.id,
        JSON.stringify(value),
      ],
    );
    return {
      status: value.decision,
      congratulate:
        value.decision === "approved" && !courier.approved_at
          ? (courier.user_id as string)
          : null,
    };
  });
  const { handleAdminAlert, notifyFromAdmin } = await import("./admin-inbox");
  await handleAdminAlert(
    courierApprovalTag(id),
    user,
    await decisionNote(value.decision),
  );
  if (result.congratulate) {
    void notifyFromAdmin(
      user,
      "approvals",
      "/admin/approvals",
      result.congratulate,
      {
        title: await msg("msg.courier.approved.title"),
        body: await msg("msg.courier.approved.body"),
        url: "/courier",
        tag: "courier-approved",
      },
    );
  }
  return { status: result.status };
}

/** عدد المندوبين بانتظار الاعتماد (يُضاف لعدّاد الاعتماد في الإدارة). */
export async function pendingCouriers() {
  return (
    await db().query(
      "SELECT count(*)::int AS n FROM jdatna.courier_profiles WHERE status='pending'",
    )
  ).rows[0].n as number;
}

/**
 * المندوب الخاص بالأسرة: تسجّله الأسرة المعتمدة بالاسم والجوال والجنسية ونوع السيارة، بتعهّدها بمعرفته
 * ومسؤوليتها عنه، ولا يُفعَّل إلا بموافقة الإدارة (قرار المالك 2026-11-28: الأسرة والمندوب العام والخاص كلها بموافقة الإدارة)، ويظهر لأسرتها فقط بشارة «مندوب خاص». لا يسجّل نفسه مندوبًا خاصًا؛ تسجّله أسرته. يدخل المندوب بجواله
 * («نسيت كلمة المرور» أول مرة برمز الجوال) فيرى طلبات التوصيل ويؤكد التوصيل.
 */
/**
 * مندوب الأسرة الخاص: الاسم والجوال والمركبة (سيارة أو دباب)؛ السيارة بنوعها ولونها.
 * carType (الوصف القديم الحر) مقبول للتوافق مع الواجهات السابقة.
 */
const familyCourierSchema = z
  .object({
    name: z.string().trim().min(2, "اكتب اسم المندوب").max(120),
    phone: z.string().trim().min(1, "اكتب جوال المندوب").max(40),
    nationality: z.enum(NATIONALITIES, { error: "اختر جنسية المندوب" }),
    vehicle: z.enum(["car", "motorcycle"], {
      error: "اختر نوع المركبة: سيارة أو دباب",
    }),
    carModel: z.string().trim().max(60).optional(),
    carColor: z.string().trim().max(30).optional(),
    pledge: z.literal(true, {
      error: "أقرّ بالتعهد بمعرفة المندوب ومسؤوليتك عنه",
    }),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.vehicle !== "car") return;
    if (!v.carModel || v.carModel.length < 2)
      ctx.addIssue({
        code: "custom",
        path: ["carModel"],
        message: "اكتب نوع السيارة (مثال: كامري 2020)",
      });
    if (!v.carColor || v.carColor.length < 2)
      ctx.addIssue({
        code: "custom",
        path: ["carColor"],
        message: "اكتب لون السيارة",
      });
  });

/** الوصف المعروض للمركبة في كل الشاشات: «سيارة كامري 2020 · أبيض» أو «دباب». */
export function vehicleLabel(v: {
  vehicle: "car" | "motorcycle";
  carModel?: string;
  carColor?: string;
}) {
  return v.vehicle === "motorcycle"
    ? "دباب"
    : `سيارة ${v.carModel} · ${v.carColor}`.slice(0, 80);
}

export const familyCourierPledge =
  "هذا المندوب «{name}» تابع لي وأعرفه، وتحت مسؤوليتي نظاميته وأمانته.";

async function approvedFamily(
  client: Pick<PoolClient, "query">,
  user: SessionUser,
  lock = false,
) {
  const family = (
    await client.query(
      `SELECT id,COALESCE(trade_name,name) AS name,city_id FROM jdatna.producer_profiles
       WHERE user_id=$1 AND status='approved'${lock ? " FOR UPDATE" : ""}`,
      [user.id],
    )
  ).rows[0] as { id: string; name: string; city_id: string } | undefined;
  if (!family)
    throw new HttpError(403, "المندوب الخاص للأسر المنتجة المعتمدة فقط");
  return family;
}

export async function familyCouriers(user: SessionUser) {
  const family = await approvedFamily(db(), user);
  const couriers = (
    await db().query(
      `SELECT k.id,k.user_id AS "userId",k.name,u.phone,k.car_type AS "carType",k.nationality,k.vehicle,k.status,k.active,
         k.review_reason AS "reviewReason",(k.status='suspended' AND k.reviewer_id IS NOT NULL AND k.reviewer_id<>$2) AS "stoppedByAdmin",
         (u.password_hash IS NOT NULL) AS joined,k.pledged_at AS "pledgedAt"
       FROM jdatna.courier_profiles k JOIN jdatna.users u ON u.id=k.user_id
       WHERE k.family_id=$1 AND u.deleted_at IS NULL
       ORDER BY (k.status='approved') DESC,k.created_at DESC`,
      [family.id, user.id],
    )
  ).rows;
  return { familyName: family.name, pledge: familyCourierPledge, couriers };
}

export async function saveFamilyCourier(user: SessionUser, input: unknown) {
  const value = familyCourierSchema.parse(input);
  const phone = normalizePhone(value.phone);
  if (phone === user.phone)
    throw new HttpError(409, "اكتب جوال المندوب، لا جوال الأسرة");
  const saved = await transaction(async (client) => {
    const family = await approvedFamily(client, user, true);
    // نفس قفل التحقق من الجوال، فلا يتسابق مع تسجيل جديد بالرقم نفسه.
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,2))", [
      phone,
    ]);
    let member = (
      await client.query(
        "SELECT id,role,permissions,deleted_at FROM jdatna.users WHERE phone=$1 FOR UPDATE",
        [phone],
      )
    ).rows[0] as
      | { id: string; role: string; permissions: string[]; deleted_at: Date }
      | undefined;
    if (member?.deleted_at)
      throw new HttpError(409, "هذا الجوال لحساب محذوف؛ سجّل جوالًا آخر");
    if (
      member &&
      (!["customer", "courier"].includes(member.role) ||
        (member.permissions?.length ?? 0) > 0)
    )
      throw new HttpError(
        409,
        "هذا الجوال لأسرة منتجة أو للإدارة؛ سجّل جوالًا آخر للمندوب",
      );
    const existing = member
      ? ((
          await client.query(
            "SELECT id,family_id,status,reviewer_id,approved_at FROM jdatna.courier_profiles WHERE user_id=$1 FOR UPDATE",
            [member.id],
          )
        ).rows[0] as
          | {
              id: string;
              family_id: string | null;
              status: string;
              reviewer_id: string | null;
              approved_at: Date | null;
            }
          | undefined)
      : undefined;
    if (existing && !existing.family_id)
      throw new HttpError(
        409,
        "هذا الجوال لمندوب عام معتمد في الموقع؛ تجده في «المندوبين» وتسند إليه مباشرة",
      );
    if (existing && existing.family_id !== family.id)
      throw new HttpError(409, "هذا المندوب مسجّل مندوبًا خاصًا لأسرة أخرى");
    if (
      existing?.status === "suspended" &&
      existing.reviewer_id &&
      existing.reviewer_id !== user.id
    )
      throw new HttpError(
        403,
        "أوقفت الإدارة هذا المندوب؛ تواصل مع الإدارة لإعادته",
      );
    if (!member) {
      // الجوال لم يسجل بعد: حساب مندوب بلا كلمة مرور؛ يدخل أول مرة بـ«نسيت كلمة المرور» برمز جواله.
      member = (
        await client.query(
          "INSERT INTO jdatna.users(id,phone,name,role,phone_verified_at) VALUES($1,$2,$3,'courier',now()) RETURNING id,role,permissions,deleted_at",
          [randomUUID(), phone, value.name],
        )
      ).rows[0];
    } else if (!existing && member!.role === "customer") {
      // حساب عميل قائم لا يُحوَّل إلى مندوب بغير موافقة صاحبه (مراجعة أمنية 2026-11-24):
      // كانت أي أسرة معتمدة تغيّر نوع حساب أي عميل برقم جواله.
      throw new HttpError(
        409,
        "هذا الجوال له حساب في الموقع. لا يُسجَّل مندوبًا إلا بموافقة صاحبه: اطلب منه أن يسجّل «مندوب» من حسابه، أو استخدم جوالًا آخر له.",
        { field: "phone" },
      );
    }
    const id = existing?.id ?? randomUUID();
    // لا يُفعَّل إلا بموافقة الإدارة. سبق أن اعتُمد (ثم أوقفته الأسرة) فيعود معتمدًا؛ غير ذلك ينتظر الاعتماد.
    const status =
      existing?.approved_at && existing.status !== "rejected"
        ? "approved"
        : "pending";
    await client.query(
      `INSERT INTO jdatna.courier_profiles(id,user_id,name,city_id,car_type,status,family_id,pledged_by,pledged_at,vehicle,car_model,car_color,nationality)
       VALUES($1,$2,$3,$4,$5,$11,$6,$7,now(),$8,$9,$10,$12)
       ON CONFLICT(user_id) DO UPDATE SET name=EXCLUDED.name,car_type=EXCLUDED.car_type,vehicle=EXCLUDED.vehicle,
         car_model=EXCLUDED.car_model,car_color=EXCLUDED.car_color,nationality=EXCLUDED.nationality,status=EXCLUDED.status,
         review_reason=NULL,reviewer_id=NULL,pledged_by=EXCLUDED.pledged_by,pledged_at=now(),updated_at=now()`,
      [
        id,
        member!.id,
        value.name,
        family.city_id,
        vehicleLabel(value),
        family.id,
        user.id,
        value.vehicle,
        value.vehicle === "car" ? value.carModel : null,
        value.vehicle === "car" ? value.carColor : null,
        status,
        value.nationality,
      ],
    );
    return {
      id,
      userId: member!.id,
      status: status as "approved" | "pending",
      familyName: family.name,
      newlyPending: status === "pending" && existing?.status !== "pending",
    };
  });
  if (saved.newlyPending)
    void notifyApprovers(
      value.name,
      await msg("alert.courier.family.body", {
        name: value.name,
        family: saved.familyName,
      }),
      await msg("alert.courier.pending.title"),
      "/admin/approvals",
      courierApprovalTag(saved.id),
    );
  return { id: saved.id, userId: saved.userId, status: saved.status };
}

/** الأسرة توقف مندوبها الخاص (يبقى سجل توصيلاته وتقييمه)، وتعيده بتسجيل جواله مرة أخرى. */
export async function stopFamilyCourier(user: SessionUser, input: unknown) {
  const { id } = z.object({ id: z.uuid() }).strict().parse(input);
  const r = await db().query(
    `UPDATE jdatna.courier_profiles k SET status='suspended',review_reason='أوقفته الأسرة',reviewer_id=$2,updated_at=now()
     FROM jdatna.producer_profiles p
     WHERE k.id=$1 AND k.family_id=p.id AND p.user_id=$2 AND k.status IN ('approved','pending') RETURNING k.id`,
    [id, user.id],
  );
  if (!r.rowCount) throw new HttpError(404, "المندوب غير موجود أو موقوف");
  return { id, status: "suspended" as const };
}
