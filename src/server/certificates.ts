import { randomUUID } from "node:crypto";
import type { SessionUser } from "../lib/types";
import { can } from "../lib/permissions";
import { HttpError } from "./security";
import { db, databaseConfigured } from "./db";

/** عدد التقييمات المطلوبة، وكلها يجب أن تكون 5 نجوم. */
/** القيمة الافتراضية؛ الفعلية من «الإعدادات» (certificate.ratings). */
export const CERTIFICATE_RATINGS = 10;
const neededRatings = async () =>
  (await import("./admin-settings")).setting("certificate.ratings");
/** تقييمات تُحسب للشهادة: الطلبات المُسلَّمة فقط (افتراضيًا)، أو كل التقييمات (من «الإعدادات»). */
const countedSql = async (alias = "") =>
  (await (await import("./admin-settings")).setting("certificate.dealtOnly"))
    ? ` AND ${alias}order_id IS NOT NULL`
    : "";

export type Certificate = {
  id: string;
  familyName: string;
  ratingsCount: number;
  issuedAt: string;
  producerSlug: string | null;
};

/** حالة تقييمات الأسرة: عددها، وهل كلها خمس نجوم. */
async function familyRatings(producerId: string) {
  const row = (
    await db().query(
      // العدد بالمقيِّمين المختلفين: حساب واحد بطلبات متكررة لا يصنع الشهادة (مراجعة أمنية 2026-11-25).
      `SELECT count(DISTINCT rater_id)::int AS total,COALESCE(min(stars),0)::int AS lowest FROM jdatna.ratings WHERE kind='family' AND target_id=$1 AND hidden_at IS NULL${await countedSql()}`,
      [producerId],
    )
  ).rows[0] as { total: number; lowest: number };
  return row;
}

/**
 * تُصدر الشهادة تلقائيًا عند بلوغ 10 تقييمات كلها 5 نجوم، مرة واحدة.
 * إن جاء بعدها تقييم أقل تبقى الشهادة كما صدرت بتاريخها.
 */
export async function awardIfEligible(producerId: string) {
  const { total, lowest } = await familyRatings(producerId);
  if (total < (await neededRatings()) || lowest < 5) return null;
  await db().query(
    `INSERT INTO jdatna.certificates(id,producer_id,family_name,ratings_count)
     SELECT $1,p.id,COALESCE(p.trade_name,p.name),$3 FROM jdatna.producer_profiles p WHERE p.id=$2
     ON CONFLICT (producer_id) DO NOTHING`,
    [randomUUID(), producerId, total],
  );
  return true;
}

/** شهادة أسرة المستخدم وتقدّمها نحوها (للوحة الأسرة). */
export async function familyCertificate(user: SessionUser) {
  const family = (
    await db().query(
      "SELECT id FROM jdatna.producer_profiles WHERE user_id=$1",
      [user.id],
    )
  ).rows[0] as { id: string } | undefined;
  if (!family) return { certificate: null, progress: null };
  // استدراك: أسرة استوفت الشرط قبل إطلاق الشهادات تحصل عليها عند فتح لوحتها.
  await awardIfEligible(family.id);
  const { total, lowest } = await familyRatings(family.id);
  const cert = (
    await db().query(
      `SELECT id,issued_at AS "issuedAt" FROM jdatna.certificates WHERE producer_id=$1`,
      [family.id],
    )
  ).rows[0] as { id: string; issuedAt: Date } | undefined;
  return {
    certificate: cert
      ? { id: cert.id, issuedAt: new Date(cert.issuedAt).toISOString() }
      : null,
    progress: {
      total,
      allFive: total > 0 && lowest === 5,
      needed: await neededRatings(),
    },
  };
}

/** الشهادة للعرض العام بالرابط (تكريم علني لا يحمل بيانات خاصة). */
export async function getCertificate(id: string): Promise<Certificate | null> {
  if (!databaseConfigured() || !/^[a-f0-9-]{36}$/i.test(id)) return null;
  const row = (
    await db().query(
      `SELECT k.id,k.family_name AS "familyName",k.ratings_count AS "ratingsCount",k.issued_at AS "issuedAt",
         CASE WHEN p.status='approved' THEN p.slug END AS "producerSlug"
       FROM jdatna.certificates k JOIN jdatna.producer_profiles p ON p.id=k.producer_id WHERE k.id=$1`,
      [id],
    )
  ).rows[0];
  return row
    ? { ...row, issuedAt: new Date(row.issuedAt).toISOString() }
    : null;
}

/** أحدث الشهادات للإعلان في الرئيسية: آخر 30 يومًا، والأسر المعتمدة فقط. */
export async function recentCertificates(limit = 3) {
  if (!databaseConfigured()) return [];
  try {
    return (
      await db().query(
        `SELECT k.id,k.family_name AS "familyName" FROM jdatna.certificates k
         JOIN jdatna.producer_profiles p ON p.id=k.producer_id
         WHERE p.status='approved' AND NOT p.review_only AND k.issued_at > now() - interval '30 days'
         ORDER BY k.issued_at DESC LIMIT $1`,
        [limit],
      )
    ).rows as { id: string; familyName: string }[];
  } catch {
    return [];
  }
}

/**
 * قسم «شهادات التميز» في الإدارة (طلب المالك 2026-11-28):
 * - الشهادات الصادرة: الأسرة، وتاريخ الإصدار، وعدد المقيِّمين وقتها، ورابط الشهادة.
 * - المتابعة: الأسر المعتمدة بلا شهادة ولها تقييمات، بتقدّمها نحو الشرط (10 مقيِّمين مختلفين كلهم 5 نجوم).
 * من استوفت الشرط ولم تصدر لها بعد (لم تفتح لوحتها) تصدر لها هنا، كما في لوحتها.
 */
export async function adminCertificates(user: SessionUser) {
  if (!can(user, "certificates"))
    throw new HttpError(403, "قسم شهادات التميز ليس ضمن صلاحياتك");
  const ready = (
    await db().query(
      `SELECT r.target_id AS id FROM jdatna.ratings r
       JOIN jdatna.producer_profiles p ON p.id=r.target_id AND p.status='approved'
       WHERE r.kind='family' AND r.hidden_at IS NULL AND NOT EXISTS(SELECT 1 FROM jdatna.certificates k WHERE k.producer_id=r.target_id)
       GROUP BY r.target_id HAVING count(DISTINCT r.rater_id)>=$1 AND min(r.stars)=5`,
      [await neededRatings()],
    )
  ).rows as { id: string }[];
  for (const f of ready) await awardIfEligible(f.id);
  const issued = (
    await db().query(
      `SELECT k.id,k.family_name AS "familyName",COALESCE(p.trade_name,p.name) AS "currentName",
         k.ratings_count AS "ratingsCount",k.issued_at AS "issuedAt",p.status,
         CASE WHEN p.status='approved' THEN p.slug END AS slug
       FROM jdatna.certificates k JOIN jdatna.producer_profiles p ON p.id=k.producer_id
       ORDER BY k.issued_at DESC LIMIT 500`,
    )
  ).rows.map((r) => ({ ...r, issuedAt: new Date(r.issuedAt).toISOString() }));
  const progress = (
    await db().query(
      `SELECT p.id,COALESCE(p.trade_name,p.name) AS name,
         CASE WHEN p.status='approved' THEN p.slug END AS slug,
         count(DISTINCT r.rater_id)::int AS raters,
         count(DISTINCT r.rater_id) FILTER (WHERE r.stars=5)::int AS "fiveStar",
         count(DISTINCT r.rater_id) FILTER (WHERE r.stars<5)::int AS below
       FROM jdatna.producer_profiles p JOIN jdatna.ratings r ON r.kind='family' AND r.target_id=p.id AND r.hidden_at IS NULL${await countedSql("r.")}
       WHERE p.status='approved' AND NOT EXISTS(SELECT 1 FROM jdatna.certificates k WHERE k.producer_id=p.id)
       GROUP BY p.id ORDER BY (count(DISTINCT r.rater_id) FILTER (WHERE r.stars<5)=0) DESC,
         count(DISTINCT r.rater_id) FILTER (WHERE r.stars=5) DESC,p.id LIMIT 200`,
    )
  ).rows;
  return { needed: await neededRatings(), issued, progress };
}
