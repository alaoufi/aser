import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

// تجربة الاستعادة (قرار المالك 2026-12-15): سكربت سليم، ويرفض الملف التالف والمفتاح الخطأ قبل أي استعادة.
const script = path.resolve("infra/backup-drill.sh");
const run = (...args: string[]) =>
  spawnSync("bash", [script, ...args], { encoding: "utf8" });

test("backup-drill.sh is valid bash", () => {
  execFileSync("bash", ["-n", script]);
});

test("the drill refuses a wrong name, a damaged file and a wrong key", (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "drill-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const key = path.join(dir, "key");
  writeFileSync(key, "right-key\n");
  assert.match(run(path.join(dir, "x.tar"), key).stdout, /DRILL FAILED/);
  const gpg = spawnSync("bash", ["-c", "command -v gpg"]);
  if (gpg.status !== 0) return t.skip("gpg not installed");
  const file = path.join(dir, "jdatna-20261215T090000Z.tar.gpg");
  execFileSync(
    "bash",
    [
      "-c",
      `echo hello | gpg --batch --yes --pinentry-mode loopback --passphrase-file "${key}" --symmetric --output "${file}"`,
    ],
    { env: { ...process.env, GNUPGHOME: dir } },
  );
  writeFileSync(
    `${file}.sha256`,
    `${"0".repeat(64)}  ${path.basename(file)}\n`,
  );
  assert.match(run(file, key).stdout, /DRILL FAILED: sha256 mismatch/);
  rmSync(`${file}.sha256`);
  const wrong = path.join(dir, "wrong");
  writeFileSync(wrong, "wrong-key\n");
  const out = spawnSync("bash", [script, file, wrong], {
    encoding: "utf8",
    env: { ...process.env, GNUPGHOME: dir },
  }).stdout;
  assert.match(out, /DRILL FAILED: cannot decrypt or unpack/);
});
