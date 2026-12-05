import { randomUUID } from "node:crypto";
import type { SessionUser } from "../lib/types";
import { db, databaseConfigured, transaction } from "./db";
import { HttpError } from "./security";

/**
 * رصد خدمة الرسائل النصية (قرار المالك 2026-12-01): مؤشر الربط مع مقدّم الخدمة، وإشعار لكل أعضاء
 * الإدارة عند التوقف والعودة، وجدول الانقطاعات بمدتها لمحاسبة مقدّم الخدمة.
 * - النتيجة تأتي من الإرسال الفعلي ومن الفحص الدوري (استعلام بلا رسالة، كل 15 دقيقة مع الصيانة).
 * - فشلان متتاليان يفتحان انقطاعًا (فلا يُحسب انقطاع لحظي)، وأول نجاح بعده يغلقه.
 * - الحالة في site_settings «sms.health»، والانقطاعات في sms_outages.
 */
const KEY = "sms.health";
const OPEN_AFTER = 2;

export type SmsHealth = {
  ok: boolean | null;
  at: string | null;
  lastOkAt: string | null;
  failures: number;
  reason: string;
  by: "send" | "check" | null;
  /** أول فشل في السلسلة الحالية: بداية الانقطاع. */
  firstFailAt?: string | null;
};
const EMPTY: SmsHealth = {
  ok: null,
  at: null,
  lastOkAt: null,
  failures: 0,
  reason: "",
  by: null,
};

async function notifyManagers(title: string, body: string, restored = false) {
  try {
    const { notifyUser } = await import("./push");
    const { recordAdminAlert } = await import("./admin-inbox");
    if (restored)
      // العودة تُغلق إشعار التوقف المفتوح في «صندوق الإشعارات» (بلا عضو: عادت الخدمة وحدها).
      await db().query(
        `UPDATE jdatna.admin_inbox SET handled_at=now(),handled_note=$1
         WHERE tag='sms-outage' AND handled_at IS NULL`,
        [body.slice(0, 300)],
      );
    else
      await recordAdminAlert("sms", {
        title,
        body,
        url: "/admin/settings",
        tag: "sms-outage",
      });
    const managers = (
      await db().query(
        `SELECT id FROM jdatna.users WHERE (role='admin' OR cardinality(permissions)>0)
           AND suspended_at IS NULL AND deleted_at IS NULL`,
      )
    ).rows as { id: string }[];
    await Promise.all(
      managers.map((m) =>
        notifyUser(m.id, {
          title,
          body,
          url: "/admin/settings",
          tag: "sms-outage",
        }).catch(() => 0),
      ),
    );
  } catch {}
}

const minutes = (from: Date, to: Date) =>
  Math.max(1, Math.round((to.getTime() - from.getTime()) / 60000));

/**
 * قرار الحالة التالية (مستقل للاختبار): نجاح يغلق الانقطاع القائم، وفشل يزيده، وفشلان متتاليان بلا
 * انقطاع قائم يفتحان انقطاعًا يبدأ من أول فشل في السلسلة.
 */
export function decideSmsHealth(
  prev: SmsHealth,
  ok: boolean,
  by: "send" | "check",
  reason: string,
  now: Date,
  openStartedAt?: Date,
): {
  next: SmsHealth;
  action: "close" | "bump" | "open" | null;
  startedAt?: Date;
  minutes?: number;
} {
  const next: SmsHealth = ok
    ? {
        ok: true,
        at: now.toISOString(),
        lastOkAt: now.toISOString(),
        failures: 0,
        reason: "",
        by,
      }
    : {
        ok: false,
        at: now.toISOString(),
        lastOkAt: prev.lastOkAt,
        failures: prev.failures + 1,
        reason: reason.slice(0, 300),
        by,
        firstFailAt:
          prev.ok === false ? (prev.firstFailAt ?? prev.at) : now.toISOString(),
      };
  if (ok)
    return openStartedAt
      ? {
          next,
          action: "close",
          minutes: minutes(new Date(openStartedAt), now),
        }
      : { next, action: null };
  if (openStartedAt) return { next, action: "bump" };
  if (next.failures >= OPEN_AFTER)
    return {
      next,
      action: "open",
      startedAt:
        prev.ok === false && prev.firstFailAt
          ? new Date(prev.firstFailAt)
          : prev.ok === false && prev.at
            ? new Date(prev.at)
            : now,
    };
  return { next, action: null };
}

/** يسجّل نتيجة إرسال أو فحص. لا يرمي أبدًا: الرصد لا يعطّل الإرسال. */
export async function recordSmsResult(
  ok: boolean,
  by: "send" | "check",
  provider: string,
  reason = "",
) {
  if (!databaseConfigured()) return;
  try {
    const events = await transaction(async (client) => {
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtext('sms-health'))",
      );
      const row = (
        await client.query(
          "SELECT value FROM jdatna.site_settings WHERE key=$1",
          [KEY],
        )
      ).rows[0];
      const prev: SmsHealth = row
        ? { ...EMPTY, ...JSON.parse(row.value) }
        : EMPTY;
      const now = new Date();
      const open = (
        await client.query(
          'SELECT id,started_at AS "startedAt" FROM jdatna.sms_outages WHERE ended_at IS NULL',
        )
      ).rows[0] as { id: string; startedAt: Date } | undefined;
      const d = decideSmsHealth(prev, ok, by, reason, now, open?.startedAt);
      const next = d.next;
      await client.query(
        `INSERT INTO jdatna.site_settings(key,value,updated_at) VALUES($1,$2,now())
         ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()`,
        [KEY, JSON.stringify(next)],
      );
      if (d.action === "close" && open) {
        await client.query(
          "UPDATE jdatna.sms_outages SET ended_at=now() WHERE id=$1",
          [open.id],
        );
        return { closed: d.minutes ?? 1 };
      }
      if (d.action === "bump" && open) {
        await client.query(
          "UPDATE jdatna.sms_outages SET failures=failures+1 WHERE id=$1",
          [open.id],
        );
        return {};
      }
      if (d.action === "open") {
        await client.query(
          `INSERT INTO jdatna.sms_outages(id,provider,started_at,detected_by,reason,failures)
           VALUES($1,$2,$3,$4,$5,$6)`,
          [
            randomUUID(),
            provider.slice(0, 40),
            d.startedAt,
            by,
            next.reason,
            next.failures,
          ],
        );
        return { opened: next.reason };
      }
      return {};
    });
    if ("opened" in events)
      await notifyManagers(
        "توقفت خدمة الرسائل النصية",
        `تعذّر الإرسال عبر ${provider}${events.opened ? `: ${events.opened}` : ""}. رموز التحقق لا تصل حتى تعود.`,
      );
    if ("closed" in events)
      await notifyManagers(
        "عادت خدمة الرسائل النصية",
        `عادت الخدمة عبر ${provider} بعد انقطاع ${events.closed} دقيقة.`,
        true,
      );
  } catch {
    // الرصد لا يعطّل شيئًا.
  }
}

function owner(user: SessionUser) {
  if (user?.role !== "admin")
    throw new HttpError(403, "حساب الرسائل النصية للمدير العام فقط");
}

/** للوحة: المؤشر، وآخر 100 انقطاع بمدتها، ومجموع الانقطاع هذا الشهر. */
export async function smsHealthStatus(user: SessionUser) {
  owner(user);
  const row = (
    await db().query("SELECT value FROM jdatna.site_settings WHERE key=$1", [
      KEY,
    ])
  ).rows[0];
  const health: SmsHealth = row
    ? { ...EMPTY, ...JSON.parse(row.value) }
    : EMPTY;
  const outages = (
    await db().query(
      `SELECT id,provider,started_at AS "startedAt",ended_at AS "endedAt",detected_by AS "detectedBy",
              reason,failures,
              ceil(extract(epoch FROM (COALESCE(ended_at,now())-started_at))/60)::int AS minutes
         FROM jdatna.sms_outages ORDER BY started_at DESC LIMIT 100`,
    )
  ).rows;
  const month = (
    await db().query(
      `SELECT count(*)::int AS count,
              COALESCE(ceil(sum(extract(epoch FROM (COALESCE(ended_at,now())-GREATEST(started_at,date_trunc('month',now()))))/60)),0)::int AS minutes
         FROM jdatna.sms_outages WHERE COALESCE(ended_at,now())>=date_trunc('month',now())`,
    )
  ).rows[0] as { count: number; minutes: number };
  return { health, outages, month };
}
