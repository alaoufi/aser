import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { can } from "../lib/permissions";
import {
  SETTINGS,
  SETTING_DEFAULTS,
  SETTING_TABS,
  GENERAL_LINKS,
  parseSetting,
  type SettingKey,
  type SettingValues,
} from "../lib/admin-settings";
import { db, databaseConfigured } from "./db";
import { HttpError } from "./security";

/**
 * «الإعدادات» بتبويبات (قرار المالك 2026-12-01): القيم في site_settings بمفاتيح «setting.<المفتاح>»،
 * محفوظة في الذاكرة دقيقة، وتتحدث فورًا بعد التعديل. تعذّر القاعدة يعيد القيم الافتراضية (القديمة).
 */
const PREFIX = "setting.";
const CACHE_MS = 60 * 1000;
let cache: { at: number; values: SettingValues } | null = null;

export async function settingValues(): Promise<SettingValues> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.values;
  const values = { ...SETTING_DEFAULTS };
  if (databaseConfigured()) {
    try {
      const rows = (
        await db().query(
          "SELECT key,value FROM jdatna.site_settings WHERE key LIKE 'setting.%'",
        )
      ).rows as { key: string; value: string }[];
      for (const r of rows) {
        const key = r.key.slice(PREFIX.length) as SettingKey;
        if (key in SETTINGS)
          (values as Record<string, unknown>)[key] = parseSetting(key, r.value);
      }
    } catch {
      // القيم الافتراضية.
    }
  }
  cache = { at: Date.now(), values };
  return values;
}
export async function setting<K extends SettingKey>(
  key: K,
): Promise<SettingValues[K]> {
  return (await settingValues())[key];
}
/** للاختبارات: التعديل يظهر فورًا. */
export function forgetSettings() {
  cache = null;
}

function guard(user: SessionUser) {
  if (!can(user, "settings")) throw new HttpError(403, "لا تملك صلاحية الوصول");
}

export async function adminSettings(user: SessionUser) {
  guard(user);
  forgetSettings();
  return {
    tabs: SETTING_TABS,
    links: GENERAL_LINKS,
    settings: Object.entries(SETTINGS).map(([key, d]) => ({ key, ...d })),
    values: await settingValues(),
  };
}

const change = z
  .object({
    key: z.enum(Object.keys(SETTINGS) as [SettingKey, ...SettingKey[]]),
    value: z.union([z.number().int(), z.boolean()]),
  })
  .strict();

export async function updateSetting(user: SessionUser, input: unknown) {
  guard(user);
  const { key, value } = change.parse(input);
  // إعدادات تبويب «الرسائل النصية» للمدير العام وحده.
  if (SETTINGS[key].tab === "sms" && user?.role !== "admin")
    throw new HttpError(403, "هذا الإعداد للمدير العام فقط");
  const d = SETTINGS[key] as (typeof SETTINGS)[SettingKey] & {
    min?: number;
    max?: number;
  };
  let stored: string;
  if (d.type === "bool") {
    if (typeof value !== "boolean") throw new HttpError(400, "قيمة غير صالحة");
    stored = value ? "on" : "off";
  } else {
    if (
      typeof value !== "number" ||
      value < (d.min ?? 0) ||
      value > (d.max ?? Number.MAX_SAFE_INTEGER)
    )
      throw new HttpError(400, `القيمة بين ${d.min} و${d.max}`);
    const choices = (d as { choices?: number[] }).choices;
    if (choices && !choices.includes(value))
      throw new HttpError(400, `اختر من: ${choices.join("، ")}`);
    stored = String(value);
  }
  const values = await settingValues();
  // ساعات التذكير: البداية قبل النهاية.
  const from =
    key === "receipt.remindFrom" ? value : values["receipt.remindFrom"];
  const to = key === "receipt.remindTo" ? value : values["receipt.remindTo"];
  if (Number(from) >= Number(to))
    throw new HttpError(400, "أول ساعة للتذكير يجب أن تسبق آخر ساعة");
  await db().query(
    `INSERT INTO jdatna.site_settings(key,value,updated_at,updated_by) VALUES($1,$2,now(),$3)
     ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now(),updated_by=EXCLUDED.updated_by`,
    [PREFIX + key, stored, user.id],
  );
  await db()
    .query(
      "INSERT INTO jdatna.admin_audit_logs(id,actor_id,action,details) VALUES(gen_random_uuid(),$1,'site.setting',$2)",
      [user.id, JSON.stringify({ key, value })],
    )
    .catch(() => {});
  forgetSettings();
  return adminSettings(user);
}
