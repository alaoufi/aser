import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decideOffsite,
  shouldAlert,
  type OffsiteState,
} from "../src/server/backup-offsite";

/**
 * الفحص الآلي لرفع النسخ إلى R2 (2026-12-25): يسأل R2 نفسه عن آخر نسخة يومية وحجمها، وينذر الإدارة
 * عند أول فشل ثم يوميًا، ويُبلغ عند العودة. ولا إنذار إن لم يُهيأ R2 في التطبيق.
 */
const now = new Date("2026-12-25T06:00:00Z");
const daily = (hoursAgo: number, sizeBytes = 1000) => ({
  file: "jdatna-20261225T020000Z.tar.gpg",
  createdAt: new Date(now.getTime() - hoursAgo * 3600_000),
  sizeBytes,
});
const empty: OffsiteState = {
  ok: null,
  checkedAt: null,
  file: null,
  fileAt: null,
  sizeBytes: null,
  reason: "",
  lastOkAt: null,
  alertedAt: null,
};

test("the latest daily backup must be recent, present in R2, and the same size", () => {
  assert.deepEqual(decideOffsite(daily(4), 1000, now), {
    ok: true,
    reason: "",
  });
  assert.match(decideOffsite(daily(4), null, now).reason, /غير موجودة في R2/);
  assert.match(decideOffsite(daily(4), 999, now).reason, /يختلف/);
  assert.match(decideOffsite(daily(31), 1000, now).reason, /31 ساعة/);
  assert.match(decideOffsite(null, null, now).reason, /لا توجد نسخة يومية/);
});

test("alert on the first failure, remind daily, and report the return", () => {
  assert.equal(shouldAlert(empty, false, now), "failed");
  const failing = { ...empty, ok: false, alertedAt: now.toISOString() };
  const later = (h: number) => new Date(now.getTime() + h * 3600_000);
  assert.equal(shouldAlert(failing, false, later(2)), null);
  assert.equal(shouldAlert(failing, false, later(24)), "failed");
  assert.equal(shouldAlert(failing, true, later(3)), "restored");
  assert.equal(shouldAlert({ ...empty, ok: true }, true, later(3)), null);
});

test(
  "the periodic check records the state, alerts managers once, and stays silent without R2",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { checkBackupOffsite, readOffsite } =
      await import("../src/server/backup-offsite");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const file = "jdatna-20261225T020000Z.tar.gpg";
    const t = new Date("2026-12-25T06:00:00Z");
    const saved = (
      await pool.query(
        "SELECT value FROM jdatna.site_settings WHERE key='backup.offsite'",
      )
    ).rows[0]?.value;
    const inbox = async () =>
      Number(
        (
          await pool.query(
            "SELECT count(*) AS n FROM jdatna.admin_inbox WHERE tag='backup-offsite' AND handled_at IS NULL",
          )
        ).rows[0].n,
      );
    try {
      await pool.query("DELETE FROM jdatna.backup_runs WHERE file=$1", [file]);
      await pool.query(
        "DELETE FROM jdatna.site_settings WHERE key='backup.offsite'",
      );
      await pool.query(
        "DELETE FROM jdatna.admin_inbox WHERE tag='backup-offsite'",
      );
      await pool.query(
        "INSERT INTO jdatna.backup_runs(file,kind,size_bytes,remote,created_at) VALUES($1,'daily',4321,true,$2)",
        [file, new Date(t.getTime() - 3 * 3600_000)],
      );
      // ناجح من البداية: لا إنذار.
      const okFirst = await checkBackupOffsite(async () => 4321, t);
      assert.equal(okFirst.checked && okFirst.ok, true);
      assert.equal(okFirst.checked && okFirst.alert, null);
      assert.equal(await inbox(), 0);
      await pool.query(
        "DELETE FROM jdatna.site_settings WHERE key='backup.offsite'",
      );
      // بلا R2 في التطبيق: لا فحص ولا إنذار.
      assert.deepEqual(
        await checkBackupOffsite(async () => "unconfigured", t),
        { checked: false },
      );
      assert.equal(await inbox(), 0);
      // «مرفوعة» في السجل لكنها غير موجودة في R2: فشل وإنذار واحد في صندوق الإدارة.
      const missing = await checkBackupOffsite(async () => null, t);
      assert.equal(missing.checked && missing.ok, false);
      assert.equal(await inbox(), 1);
      assert.equal((await readOffsite()).ok, false);
      const alertBody = (
        await pool.query(
          "SELECT body FROM jdatna.admin_inbox WHERE tag='backup-offsite' AND handled_at IS NULL",
        )
      ).rows[0].body as string;
      assert.match(alertBody, /غير موجودة في R2/);
      assert.match(alertBody, /آخر تحقق ناجح/);
      // الفحص التالي بعد 15 دقيقة: لا إنذار جديد.
      const again = await checkBackupOffsite(
        async () => null,
        new Date(t.getTime() + 15 * 60_000),
      );
      assert.equal(again.checked && again.alert, null);
      // وصلت بالحجم نفسه: نجاح، ويُغلق الإنذار.
      const fixed = await checkBackupOffsite(
        async (f) => (f === file ? 4321 : null),
        new Date(t.getTime() + 30 * 60_000),
      );
      assert.equal(fixed.checked && fixed.ok, true);
      assert.equal(fixed.checked && fixed.alert, "restored");
      assert.equal(await inbox(), 0);
      const state = await readOffsite();
      assert.equal(state.file, file);
      assert.equal(state.sizeBytes, 4321);
    } finally {
      await pool.query("DELETE FROM jdatna.backup_runs WHERE file=$1", [file]);
      await pool.query(
        "DELETE FROM jdatna.admin_inbox WHERE tag='backup-offsite'",
      );
      if (saved === undefined)
        await pool.query(
          "DELETE FROM jdatna.site_settings WHERE key='backup.offsite'",
        );
      else
        await pool.query(
          "UPDATE jdatna.site_settings SET value=$1 WHERE key='backup.offsite'",
          [saved],
        );
    }
  },
);
