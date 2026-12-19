import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { siteTextDefaults } from "../src/lib/site-texts";

/**
 * طلب المالك 2026-12-18 («راجع كل كلمة أو جملة في الموقع»): كل رسالة خطأ يراها العضو أو الأسرة
 * نصها في «نصوص الموقع»، فتعرض src/server/http.ts ما عدّلته الإدارة. رسائل لوحة الإدارة مستثناة
 * بقرار المالك (2026-12-17: «بدون لوحة الإدارة»)، وهي في الملفات والمسارات الإدارية أدناه.
 */
const ADMIN_ONLY =
  /^(app\/api\/admin\/|app\/api\/auth\/admin|server\/(admin|admin-inbox|admin-messages|admin-settings|ads|backups|brand|certificates|coverage|dialect|insights|members|menu-layout|moderation|referrals|security-events|settings|sms-account|sms-health|suggestions|support|views|subscriptions|couriers|recipes|recipe-books|account|auth|management|store-review)\.ts)/;
const ADMIN_MESSAGES =
  /سبب الرفض ليعرفه الكاتب|منصة المركز السعودي للأعمال|صلاحية|للمدير|للإدارة فقط|لمن أُعطي قسمها|ليست ضمن|مراجعة ملف أسرتك بنفسك|مراجعة حسابك بنفسك|المراجعة|التوثيق للأسرة|الإخفاء للأسرة|ليست مخفية|لم تتعهد|المدير الوحيد|حذف الأعضاء|لا تحذف حسابك من هنا|أوقف العضو|حساب إداري|لوحة الإدارة|رمز دخول الإدارة|مستلم|لمن له صلاحيتها/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}
test("every member- or family-facing server error message is a site text", () => {
  const values = new Set<string>(Object.values(siteTextDefaults));
  const missing: string[] = [];
  for (const f of files("src").filter((f) => /\.ts$/.test(f))) {
    const rel = f.replace(/^src\//, "");
    if (rel.startsWith("lib/site-text")) continue;
    const s = readFileSync(f, "utf8");
    for (const m of s.matchAll(
      /new HttpError\(\s*\d+\s*,\s*"((?:[^"\\]|\\.)*)"/g,
    )) {
      const text = m[1];
      if (!/[\u0600-\u06FF]/.test(text) || values.has(text)) continue;
      if (ADMIN_ONLY.test(rel) && ADMIN_MESSAGES.test(text)) continue;
      if (
        /^server\/(admin|admin-inbox|admin-settings|ads|backups|brand|certificates|coverage|dialect|insights|members|menu-layout|moderation|referrals|security-events|sms-account|sms-health|suggestions|support|views|recipe-books)\.ts$/.test(
          rel,
        )
      )
        continue;
      if (rel.startsWith("app/api/admin/")) continue;
      missing.push(`${rel}: ${text}`);
    }
  }
  assert.deepEqual(missing, []);
});
