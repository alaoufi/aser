import { db, databaseConfigured } from "./db";

/**
 * الفحص الآلي لرفع النسخ إلى التخزين الخارجي R2 (طلب المالك 2026-12-25، بعد ملاحظة فاحص خارجي:
 * «كود الرفع وحده لا يثبت الرفع»). يعمل مع الصيانة كل 15 دقيقة:
 * - يأخذ آخر نسخة يومية من سجل النسخ، ويسأل R2 نفسه عنها (HeadObject): موجودة؟ وبالحجم المسجّل؟
 * - لا نسخة يومية خلال 30 ساعة، أو غير موجودة في R2، أو بحجم مختلف: فشل.
 * - أول فشل يُشعر من لهم صلاحية النسخ (جوال + صندوق الإشعارات بمصدر «الأمان»)، ويتكرر التذكير يوميًا
 *   ما دام الفشل، والعودة تُغلق الإشعار وتُبلغ بها.
 * - الحالة في site_settings «backup.offsite» وتظهر في الإدارة ← التقارير ← النسخ الاحتياطية.
 */
const KEY = "backup.offsite";
const TAG = "backup-offsite";
/** النسخة اليومية 05:00 بتوقيت الرياض؛ 30 ساعة تترك مهلة لتأخر النسخ والرفع. */
export const DAILY_MAX_HOURS = 30;
/** النسخة الأحدث من ساعة قد يكون رفعها جاريًا، فيُفحص ما قبلها. */
const UPLOAD_GRACE_MINUTES = 60;
const REMIND_HOURS = 24;

export type OffsiteState = {
  ok: boolean | null;
  checkedAt: string | null;
  file: string | null;
  fileAt: string | null;
  sizeBytes: number | null;
  reason: string;
  lastOkAt: string | null;
  alertedAt: string | null;
};
const EMPTY: OffsiteState = {
  ok: null,
  checkedAt: null,
  file: null,
  fileAt: null,
  sizeBytes: null,
  reason: "",
  lastOkAt: null,
  alertedAt: null,
};

type Daily = { file: string; createdAt: Date; sizeBytes: number };

/** قرار الفحص (مستقل للاختبار). remote: الحجم في R2، أو null إن لم توجد. */
export function decideOffsite(
  latest: Daily | null,
  remote: number | null,
  now: Date,
): { ok: boolean; reason: string } {
  if (!latest) return { ok: false, reason: "لا توجد نسخة يومية في سجل النسخ" };
  const hours = (now.getTime() - latest.createdAt.getTime()) / 3600_000;
  if (hours > DAILY_MAX_HOURS)
    return {
      ok: false,
      reason: `آخر نسخة يومية مضى عليها ${Math.floor(hours)} ساعة`,
    };
  if (remote === null)
    return { ok: false, reason: "آخر نسخة يومية غير موجودة في R2" };
  if (remote !== latest.sizeBytes)
    return {
      ok: false,
      reason: `حجمها في R2 (${remote}) يختلف عن المسجّل (${latest.sizeBytes})`,
    };
  return { ok: true, reason: "" };
}

/** هل يُرسل إشعار الآن؟ أول فشل، ثم مرة كل 24 ساعة ما دام الفشل. */
export function shouldAlert(prev: OffsiteState, ok: boolean, now: Date) {
  if (ok) return prev.ok === false ? "restored" : null;
  if (prev.ok !== false || !prev.alertedAt) return "failed";
  return now.getTime() - Date.parse(prev.alertedAt) >= REMIND_HOURS * 3600_000
    ? "failed"
    : null;
}

const riyadh = (iso: string) =>
  new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
    timeZone: "Asia/Riyadh",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));

async function notify(
  kind: "failed" | "restored",
  reason: string,
  lastOkAt: string | null,
) {
  try {
    const { notifyUser } = await import("./push");
    const { recordAdminAlert } = await import("./admin-inbox");
    const title =
      kind === "failed"
        ? "⚠️ النسخة الاحتياطية لم تصل إلى R2"
        : "✓ عادت النسخ الاحتياطية تصل إلى R2";
    const body =
      kind === "failed"
        ? `${reason}. آخر تحقق ناجح: ${lastOkAt ? riyadh(lastOkAt) : "لا يوجد"}. تحقق من خدمة النسخ والرفع على الخادم.`
        : "آخر نسخة يومية موجودة في R2 بالحجم المسجّل.";
    if (kind === "restored")
      await db().query(
        `UPDATE jdatna.admin_inbox SET handled_at=now(),handled_note=$1
         WHERE tag=$2 AND handled_at IS NULL`,
        [body, TAG],
      );
    else
      await recordAdminAlert("security", {
        title,
        body,
        url: "/admin/backups",
        tag: TAG,
      });
    const managers = (
      await db().query(
        `SELECT id FROM jdatna.users WHERE (role='admin' OR 'backups'=ANY(permissions))
           AND suspended_at IS NULL AND deleted_at IS NULL`,
      )
    ).rows as { id: string }[];
    await Promise.all(
      managers.map((m) =>
        notifyUser(m.id, {
          title,
          body,
          url: "/admin/backups",
          tag: TAG,
        }).catch(() => 0),
      ),
    );
  } catch {}
}

export async function readOffsite(): Promise<OffsiteState> {
  const row = (
    await db().query("SELECT value FROM jdatna.site_settings WHERE key=$1", [
      KEY,
    ])
  ).rows[0];
  return row ? { ...EMPTY, ...JSON.parse(row.value) } : EMPTY;
}

/**
 * الفحص الدوري. يعيد checked:false إن لم يُهيأ R2 في التطبيق (لا يمكن التحقق، فلا إنذار كاذب).
 * remoteSize للاختبار.
 */
export async function checkBackupOffsite(
  remoteSize?: (file: string) => Promise<number | null | "unconfigured">,
  now = new Date(),
) {
  if (!databaseConfigured()) return { checked: false as const };
  const size = remoteSize ?? (await import("./backups")).remoteBackupSize;
  const latest = (
    await db().query(
      `SELECT file,created_at AS "createdAt",size_bytes::float8 AS "sizeBytes"
       FROM jdatna.backup_runs WHERE kind='daily' AND created_at <= $1::timestamptz - make_interval(mins => $2)
       ORDER BY created_at DESC LIMIT 1`,
      [now.toISOString(), UPLOAD_GRACE_MINUTES],
    )
  ).rows[0] as Daily | undefined;
  // بلا نسخة يومية يُسأل باسم فارغ: يكشف هل R2 مهيأ دون أي طلب للتخزين.
  const r = await size(latest?.file ?? "");
  if (r === "unconfigured") return { checked: false as const };
  const remote = latest ? r : null;
  const d = decideOffsite(latest ?? null, remote, now);
  const prev = await readOffsite();
  const alert = shouldAlert(prev, d.ok, now);
  const next: OffsiteState = {
    ok: d.ok,
    checkedAt: now.toISOString(),
    file: latest?.file ?? null,
    fileAt: latest ? new Date(latest.createdAt).toISOString() : null,
    sizeBytes: d.ok ? remote : (latest?.sizeBytes ?? null),
    reason: d.reason,
    lastOkAt: d.ok ? now.toISOString() : prev.lastOkAt,
    alertedAt:
      alert === "failed" ? now.toISOString() : d.ok ? null : prev.alertedAt,
  };
  await db().query(
    `INSERT INTO jdatna.site_settings(key,value,updated_at) VALUES($1,$2,now())
     ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()`,
    [KEY, JSON.stringify(next)],
  );
  if (alert) await notify(alert, d.reason, next.lastOkAt);
  return { checked: true as const, ok: d.ok, reason: d.reason, alert };
}
