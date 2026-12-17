import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * مراجعة 2026-12-18: كل واجهة تقرأ جسم الطلب عبر `jsonBody` (حده 64KB) أو قارئ محدود،
 * لا `request.json()` المباشر الذي يقبل جسمًا بلا حد فيستنزف ذاكرة الخادم.
 */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}
test("no API route reads an unbounded JSON body", () => {
  const offenders = files("src/app/api").filter(
    (f) =>
      f.endsWith(".ts") &&
      /\b(request|req)\.json\(\)/.test(readFileSync(f, "utf8")),
  );
  assert.deepEqual(offenders, []);
});
