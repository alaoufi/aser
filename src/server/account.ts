import { randomUUID } from "node:crypto";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { z } from "zod";
import type { PoolClient } from "pg";
import type { SessionUser } from "../lib/types";
import { db, transaction } from "./db";
import { HttpError } from "./security";

/** العبارة التي يكتبها المستخدم لتأكيد الحذف النهائي. */
import {
  DELETE_CONFIRMATION,
  isDeleteConfirmation,
} from "../lib/delete-confirmation";
export { DELETE_CONFIRMATION };

/**
 * حذف الحساب من داخل التطبيق (شرط آبل وقوقل بلاي): يُحذف الحساب وكل متعلقاته نهائيًا
 * (الطلبات، العروض، المنتجات، التقييمات، بيانات الأسرة ومستنداتها، ملف المندوب وهويته، «دليلي»،
 * طلباته المنشورة، اهتماماته، دعواته، اقتراحاته، أجهزة إشعاراته، الجلسات)،
 * وتبقى المحادثات وحدها كما هي للرجوع إليها عند النزاع.
 */
export async function deleteAccount(user: SessionUser, input: unknown) {
  const { confirm } = z.object({ confirm: z.string() }).strict().parse(input);
  if (!isDeleteConfirmation(confirm))
    throw new HttpError(400, `اكتب «${DELETE_CONFIRMATION}» لتأكيد الحذف`, {
      textKey: "x.err.account.deleteConfirm",
      textVars: { phrase: DELETE_CONFIRMATION },
    });
  const objectKeys = await transaction(async (client) => {
    const me = (
      await client.query(
        "SELECT role,deleted_at FROM jdatna.users WHERE id=$1 FOR UPDATE",
        [user.id],
      )
    ).rows[0];
    if (!me || me.deleted_at) throw new HttpError(404, "الحساب غير موجود");
    if (me.role === "admin") {
      const admins = (
        await client.query(
          "SELECT count(*)::int AS n FROM jdatna.users WHERE role='admin' AND suspended_at IS NULL AND deleted_at IS NULL",
        )
      ).rows[0].n as number;
      if (admins <= 1)
        throw new HttpError(
          409,
          "أنت المدير الوحيد؛ عيّن مديرًا آخر قبل حذف حسابك",
        );
    }
    return purgeAccount(client, user.id, user.id, "account.delete");
  });
  await removeStoredObjects(objectKeys);
  return { deleted: true };
}

/**
 * حذف عضو موقوف من «الأعضاء والصلاحيات» (طلب المالك 2026-11-28): للمدير العام فقط، والعضو موقوف أولًا،
 * ولا يُحذف حساب إداري ولا حسابك. يحذف كل متعلقاته كحذف الحساب تمامًا (اختيار المالك): تبقى المحادثات
 * وعقود الاشتراك فقط باسم «حساب محذوف» للرجوع إليها عند النزاع.
 */
export const MEMBER_DELETE_CONFIRMATION = "حذف نهائي";
export async function adminDeleteMember(user: SessionUser, input: unknown) {
  if (user.role !== "admin")
    throw new HttpError(403, "حذف الأعضاء للمدير العام فقط");
  const { id, confirm } = z
    .object({ id: z.uuid(), confirm: z.string() })
    .strict()
    .parse(input);
  if (confirm.trim() !== MEMBER_DELETE_CONFIRMATION)
    throw new HttpError(
      400,
      `اكتب «${MEMBER_DELETE_CONFIRMATION}» لتأكيد الحذف`,
    );
  if (id === user.id)
    throw new HttpError(400, "لا تحذف حسابك من هنا؛ احذفه من «حسابي»");
  const objectKeys = await transaction(async (client) => {
    const target = (
      await client.query(
        "SELECT role,permissions,suspended_at,deleted_at FROM jdatna.users WHERE id=$1 FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (!target || target.deleted_at)
      throw new HttpError(404, "العضو غير موجود");
    if (!target.suspended_at)
      throw new HttpError(409, "أوقف العضو أولًا، ثم يظهر له «حذف»");
    if (target.role === "admin" || (target.permissions ?? []).length > 0)
      throw new HttpError(
        409,
        "حساب إداري: أزل صلاحياته من «تعديل» أولًا، ثم احذفه",
      );
    return purgeAccount(client, id, user.id, "member.delete");
  });
  await removeStoredObjects(objectKeys);
  return { deleted: true };
}

/** كل متعلقات الحساب تُحذف نهائيًا داخل المعاملة؛ ويعيد مفاتيح ملفات التخزين لحذفها بعد الحفظ. */
async function purgeAccount(
  client: PoolClient,
  targetId: string,
  actorId: string,
  action: "account.delete" | "member.delete",
) {
  const user = { id: targetId };
  {
    // كل متعلقات الحساب تُحذف نهائيًا، وتبقى المحادثات كما هي للرجوع إليها عند النزاع.
    const family = (
      await client.query(
        "SELECT id FROM jdatna.producer_profiles WHERE user_id=$1",
        [user.id],
      )
    ).rows[0] as { id: string } | undefined;
    const del = (sql: string, args: unknown[]) => client.query(sql, args);
    // ملفات التخزين التي تُحذف بعد الحفظ: صور مكتبة الأسرة ومستندات الحساب (مراجعة 2026-11-24).
    const libraryKeys: string[] = [];
    // طلباته كعميل، وتقييماته وتقييمات الآخرين له.
    await del("DELETE FROM jdatna.order_requests WHERE user_id=$1", [user.id]);
    await del(
      "DELETE FROM jdatna.ratings WHERE rater_id=$1 OR (kind='member' AND target_id=$1)",
      [user.id],
    );
    if (family) {
      const products = (
        await client.query(
          "SELECT id FROM jdatna.products WHERE producer_id=$1",
          [family.id],
        )
      ).rows.map((r) => r.id as string);
      // طلبات الأسرة وعروضها ومنتجاتها وتقييماتها وشهادتها وكل بياناتها.
      await del("DELETE FROM jdatna.certificates WHERE producer_id=$1", [
        family.id,
      ]);
      await del("DELETE FROM jdatna.order_requests WHERE producer_id=$1", [
        family.id,
      ]);
      await del("DELETE FROM jdatna.offers WHERE producer_id=$1", [family.id]);
      // طلبات الاشتراك عند الأسرة، إلا ما صار عقدًا (العقود لا تُحذف أبدًا).
      await del(
        `DELETE FROM jdatna.subscription_requests s WHERE s.producer_id=$1
           AND NOT EXISTS(SELECT 1 FROM jdatna.subscription_contracts c WHERE c.subscription_id=s.id)`,
        [family.id],
      );
      await del(
        "DELETE FROM jdatna.ratings WHERE (kind='family' AND target_id=$1) OR (kind='product' AND target_id=ANY($2::uuid[]))",
        [family.id, products],
      );
      await del("DELETE FROM jdatna.reports WHERE product_id=ANY($1::uuid[])", [
        products,
      ]);
      for (const table of [
        "product_categories",
        "product_allergens",
        "product_media",
      ])
        await del(
          `DELETE FROM jdatna.${table} WHERE product_id=ANY($1::uuid[])`,
          [products],
        );
      await del("DELETE FROM jdatna.products WHERE producer_id=$1", [
        family.id,
      ]);
      for (const table of [
        "producer_verifications",
        "producer_categories",
        "producer_social_links",
        "business_hours",
        "delivery_areas",
        "pickup_locations",
        "producer_coverage",
        "producer_coverage_details",
        "producer_zones",
        "producer_cooking_days",
        "producer_private",
        "producer_brand",
        "producer_subscription_plans",
        "subscription_menu_items",
        // الأسرة في «دليلي» عند الآخرين.
        "directory_entries",
      ])
        await del(`DELETE FROM jdatna.${table} WHERE producer_id=$1`, [
          family.id,
        ]);
      // صور المكتبة: صور المنتجات تشير إليها (/api/media/<id>)، فتُحذف ملفاتها من التخزين أيضًا.
      libraryKeys.push(
        ...(
          await client.query(
            "DELETE FROM jdatna.photo_library WHERE producer_id=$1 RETURNING object_key",
            [family.id],
          )
        ).rows.map((r) => r.object_key as string),
      );
      // مندوبو الأسرة الخاصون يتوقفون بحذفها (حساباتهم ومحادثاتهم تبقى كما هي).
      await del(
        `UPDATE jdatna.courier_profiles SET status='suspended',active=false,review_reason='حُذف حساب الأسرة',updated_at=now()
         WHERE family_id=$1`,
        [family.id],
      );
      // يبقى سطر الأسرة إن ارتبط به ما لا يُحذف: محادثات، بلاغات، مندوب خاص، أو عقد اشتراك (لا يُحذف أبدًا).
      const kept = (
        await client.query(
          `SELECT EXISTS(SELECT 1 FROM jdatna.conversations WHERE producer_id=$1)
             OR EXISTS(SELECT 1 FROM jdatna.reports WHERE producer_id=$1)
             OR EXISTS(SELECT 1 FROM jdatna.courier_profiles WHERE family_id=$1)
             OR EXISTS(SELECT 1 FROM jdatna.subscription_contracts WHERE producer_id=$1) AS kept`,
          [family.id],
        )
      ).rows[0].kept as boolean;
      if (kept)
        // يبقى سطر الأسرة فقط لربط محادثاتها وبلاغاتها، موقوفًا ومخفيًا بلا بيانات.
        await del(
          `UPDATE jdatna.producer_profiles SET status='suspended',name='أسرة محذوفة',trade_name=NULL,description='',
             neighborhood=NULL,phone='—',whatsapp=NULL,logo_url=NULL,cover_url=NULL,verified=false,updated_at=now()
           WHERE id=$1`,
          [family.id],
        );
      else
        await del("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
          family.id,
        ]);
    }
    // حساب المندوب: ملفه (الاسم، الهوية المشفرة، السيارة) ومراكزه وتوصيلاته، ويُحذف قبل مستنداته
    // لأن ملفه يشير إلى صورة هويته.
    const courier = (
      await client.query<{ id: string }>(
        "SELECT id FROM jdatna.courier_profiles WHERE user_id=$1",
        [user.id],
      )
    ).rows[0];
    await del("DELETE FROM jdatna.order_couriers WHERE courier_user_id=$1", [
      user.id,
    ]);
    if (courier)
      await del("DELETE FROM jdatna.courier_profiles WHERE id=$1", [
        courier.id,
      ]);
    const documents = (
      await client.query(
        "DELETE FROM jdatna.producer_documents WHERE user_id=$1 RETURNING object_key",
        [user.id],
      )
    ).rows.map((r) => r.object_key as string);
    for (const sql of [
      "DELETE FROM jdatna.reports WHERE reporter_id=$1 AND producer_id IS NULL",
      "DELETE FROM jdatna.offer_preferences WHERE user_id=$1",
      "DELETE FROM jdatna.push_subscriptions WHERE user_id=$1",
      "DELETE FROM jdatna.apns_devices WHERE user_id=$1",
      "DELETE FROM jdatna.member_interests WHERE user_id=$1",
      "DELETE FROM jdatna.member_locations WHERE user_id=$1",
      "DELETE FROM jdatna.member_product_views WHERE user_id=$1",
      // «دليلي» له، وهو في «دليلي» عند الآخرين.
      "DELETE FROM jdatna.directory_entries WHERE owner_id=$1 OR customer_id=$1",
      // طلباته المنشورة للأسر.
      "DELETE FROM jdatna.customer_requests WHERE user_id=$1",
      // الدعوات: من دعاهم ومن دعاه.
      "DELETE FROM jdatna.referrals WHERE referrer_id=$1 OR referred_id=$1",
      // اقتراحاته (فيها اسمه ووسيلة تواصله).
      "DELETE FROM jdatna.suggestions WHERE user_id=$1",
      // طلبات اشتراكه كعميل، إلا ما صار عقدًا.
      `DELETE FROM jdatna.subscription_requests s WHERE s.user_id=$1
         AND NOT EXISTS(SELECT 1 FROM jdatna.subscription_contracts c WHERE c.subscription_id=s.id)`,
      // سجل الأمان يبقى للحماية، بلا ربط بالحساب.
      "UPDATE jdatna.security_events SET user_id=NULL WHERE user_id=$1",
      "DELETE FROM jdatna.sessions WHERE user_id=$1",
    ])
      await del(sql, [user.id]);
    // يبقى سطر المستخدم لربط محادثاته، باسمه موسومًا بالحذف ليُعرف عند النزاع.
    await client.query(
      `UPDATE jdatna.users SET name=left(name,100)||' (حساب محذوف)',phone=$2,username=NULL,password_hash=NULL,
         permissions='{}',suspended_at=now(),deleted_at=now() WHERE id=$1`,
      [user.id, `deleted:${user.id}`],
    );
    await client.query(
      "INSERT INTO jdatna.admin_audit_logs(id,actor_id,action,target_id,details) VALUES($1,$2,$3,$4,$5)",
      [
        randomUUID(),
        actorId,
        action,
        user.id,
        JSON.stringify({ family: Boolean(family) }),
      ],
    );
    return [...documents, ...libraryKeys];
  }
}

/** ملفات المستندات الخاصة وصور المكتبة تُحذف من التخزين بعد الحفظ؛ تعذّر الحذف لا يعيد الحساب. */
async function removeStoredObjects(objectKeys: string[]) {
  if (objectKeys.length) {
    try {
      const { storage } = await import("./storage");
      const client = storage();
      await Promise.all(
        objectKeys.map((Key) =>
          client
            .send(
              new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key }),
            )
            .catch(() => {}),
        ),
      );
    } catch {
      // التخزين غير مهيأ في هذه البيئة.
    }
  }
}

/** للتأكد في الاختبارات: هل الحساب محذوف؟ */
export async function isDeleted(id: string) {
  return Boolean(
    (await db().query("SELECT deleted_at FROM jdatna.users WHERE id=$1", [id]))
      .rows[0]?.deleted_at,
  );
}
