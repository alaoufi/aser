#!/usr/bin/env node
/**
 * اختيار اختبارات المتصفح لطلب الدمج (قرار المالك 2026-12-21: «اختبار ما تم عمله فقط، وبعد فترة صيانة
 * تختبر الموقع كاملًا»). يقرأ الملفات المتغيرة منذ الفرع الأساسي ويطبع ملفات الاختبار المرتبطة بها، أو ALL.
 *
 * - ملف اختبار متغير: يُشغَّل.
 * - ملف مصدر: يُشتق منه كلمات (اسم الملف ومسار الصفحة أو الواجهة) وتُختار الاختبارات التي يحمل اسمها
 *   إحداها (بأول 6 أحرف، فـ«categories» تطابق «category-admin»).
 * - ملف عام يمس كل الصفحات (التخطيط، الأنماط العامة، الجلسة، الإعدادات…): كل الاختبارات.
 * - ملف مصدر لا يطابق أي اختبار: كل الاختبارات (احتياط؛ لا يُترك تغيير بلا فحص).
 * - ملفات لا تغيّر سلوك الصفحات (المستندات، النصوص الافتراضية، الدليل، رقم الإصدار، الترحيلات واختبارات
 *   الخادم التي تفحصها مهمة قاعدة البيانات): لا تضيف شيئًا.
 * ويُضاف دائمًا اختبار تنقل سريع. الكامل يعمل يوميًا في «الفحص الكامل الدوري» (full-tests.yml).
 *
 * الاستعمال: node scripts/select-e2e.mjs <base-ref>
 */
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";

const base = process.argv[2] ?? "origin/codex/jdatna-platform";
const changed = execFileSync("git", ["diff", "--name-only", `${base}...HEAD`], {
  encoding: "utf8",
})
  .split("\n")
  .map((f) => f.trim())
  .filter(Boolean);

const SPECS = readdirSync("tests/e2e").filter((f) => /\.spec\.tsx?$/.test(f));
const ALWAYS = ["navigation.spec.ts"];

const GLOBAL = [
  /^src\/app\/layout\.tsx$/,
  /^src\/app\/globals\.css$/,
  /^src\/app\/\(home\)\//,
  /^src\/components\/forms\/(session|shared|message)\.tsx?$/,
  /^src\/components\/site-texts\.tsx$/,
  /^src\/components\/public\/(popup-dismiss|confirm-host|save-toast|mobile-navigation|nav-progress)\.tsx$/,
  /^src\/server\/(http|db|auth|security|settings|messages|flood)\.ts$/,
  /^src\/(middleware|proxy)\.ts$/,
  /^src\/lib\/(types|permissions|seo)\.ts$/,
  /^public\/sw\.js$/,
  /^package(-lock)?\.json$/,
  /^next\.config\./,
  /^playwright\.config\.ts$/,
  /^tests\/e2e\/[^/]*\.ts$/, // مساعد مشترك (confirm.ts…) لا ملف اختبار
];
const NEUTRAL = [
  /^docs\//,
  /\.md$/,
  /^src\/lib\/site-texts(-extra)?/,
  /^src\/lib\/site-text-labels\.ts$/,
  /^src\/lib\/version\.ts$/,
  /^src\/components\/public\/guide-content\.ts$/,
  /^migrations\//,
  /^tests\/[^/]+\.test\.ts$/,
  /^scripts\//,
  /^\.github\//,
  /^next-env\.d\.ts$/,
  /^ios\/|^android\//,
];
// كلمات لا تميّز صفحة بعينها.
const GENERIC = new Set(
  "src app api components forms public admin server lib page route layout index shared tools types loading module client utils helpers".split(
    " ",
  ),
);

const stem = (w) =>
  w
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .slice(0, 6);
function tokens(file) {
  const parts = file
    .replace(/\.(tsx?|css|mjs|js)$/, "")
    .split(/[/.\-_[\]()]+/)
    .map(stem)
    .filter((w) => w.length >= 4 && !GENERIC.has(w));
  return [...new Set(parts)];
}

const picked = new Set();
let all = false;
for (const file of changed) {
  if (/^tests\/e2e\/.*\.spec\.tsx?$/.test(file)) {
    picked.add(file.replace("tests/e2e/", ""));
    continue;
  }
  if (NEUTRAL.some((r) => r.test(file))) continue;
  if (GLOBAL.some((r) => r.test(file))) {
    all = true;
    break;
  }
  const words = tokens(file);
  const base = file
    .split("/")
    .pop()
    .replace(/\.(tsx?|css|mjs|js)$/, "");
  const hits = SPECS.filter((spec) => {
    const name = spec.replace(/\.spec\.tsx?$/, "");
    // اسم الملف هو اسم الاختبار نفسه (admin-tools.tsx ↔ admin-tools.spec.ts).
    if (name === base) return true;
    return name
      .split("-")
      .map(stem)
      .some((p) => p.length >= 4 && words.includes(p));
  });
  if (!hits.length) {
    all = true;
    break;
  }
  for (const h of hits) picked.add(h);
}

if (all) console.log("ALL");
else
  console.log(
    [...new Set([...ALWAYS, ...picked])]
      .filter((s) => SPECS.includes(s))
      .map((s) => `tests/e2e/${s}`)
      .join(" "),
  );
