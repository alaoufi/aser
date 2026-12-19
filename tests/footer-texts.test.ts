import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { siteTextDefaults } from "../src/lib/site-texts";
import { siteTextLabels } from "../src/lib/site-text-labels";

// ملاحظة المالك 2026-12-19: «© 2026 أكلات جدتنا» والزخرفة «✧» لم تكونا في «نصوص الموقع».
test("footer copyright and mark are editable site texts, not hardcoded", () => {
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  assert.doesNotMatch(layout, /©/);
  assert.doesNotMatch(layout, /✧/);
  assert.equal(siteTextDefaults["footer.copyright"], "© {year} {brand}");
  assert.equal(siteTextDefaults["footer.madeMark"], "✧");
  for (const key of ["footer.copyright", "footer.madeMark"] as const)
    assert.ok(siteTextLabels[key], `${key} has a label`);
});
