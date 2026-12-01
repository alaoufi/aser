import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { parseSetting, SETTING_DEFAULTS } from "../src/lib/admin-settings";
import { chatOrderActions } from "../src/server/chat-orders";

/** «الإعدادات» بتبويبات (2026-12-01): القيم الافتراضية هي القديمة، والقيمة غير الصالحة تعود للأصل. */
test("setting values parse within their bounds and fall back to the default", () => {
  assert.equal(SETTING_DEFAULTS["order.cancelMinutes"], 10);
  assert.equal(SETTING_DEFAULTS["receipt.windowDays"], 14);
  assert.equal(SETTING_DEFAULTS["certificate.ratings"], 10);
  assert.equal(SETTING_DEFAULTS["otp.dailyPerPhone"], 15);
  assert.equal(parseSetting("order.cancelMinutes", "30"), 30);
  assert.equal(parseSetting("order.cancelMinutes", "0"), 10);
  assert.equal(parseSetting("order.cancelMinutes", "abc"), 10);
  assert.equal(parseSetting("receipt.reminders", "off"), false);
  assert.equal(parseSetting("receipt.reminders", "x"), true);
});

test("the cancel window follows the setting", () => {
  const now = Date.now();
  const done = {
    status: "completed",
    completedAt: new Date(now - 15 * 60 * 1000),
    cancelRequestedBy: null,
  };
  assert.deepEqual(chatOrderActions(done, "customer", "u", now), [
    "request-cancel",
  ]);
  assert.deepEqual(
    chatOrderActions(done, "customer", "u", now, 30 * 60 * 1000),
    ["cancel"],
  );
});

test(
  "managers with the settings permission change a value, within bounds, and it is logged",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const m = await import("../src/server/admin-settings");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const ids: string[] = [];
    const user = async (permissions: string[]) => {
      const id = randomUUID();
      ids.push(id);
      await pool.query(
        "INSERT INTO jdatna.users(id,phone,name,role,phone_verified_at,permissions) VALUES($1,$2,'مدير',$3,now(),$4)",
        [
          id,
          "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
          "customer",
          permissions,
        ],
      );
      return { id, role: "customer", permissions } as never;
    };
    try {
      const staff = await user(["settings"]);
      const other = await user(["dialect"]);
      await assert.rejects(m.adminSettings(other), { status: 403 });
      const data = await m.adminSettings(staff);
      assert.ok(data.settings.some((s) => s.key === "order.cancelMinutes"));
      await assert.rejects(
        m.updateSetting(staff, { key: "order.cancelMinutes", value: 500 }),
        { status: 400 },
      );
      await assert.rejects(
        m.updateSetting(staff, { key: "receipt.remindFrom", value: 22 }),
        { status: 400 },
      );
      // عدد أرقام الرمز في تبويب «الرسائل النصية»: للمدير العام وحده.
      await assert.rejects(
        m.updateSetting(staff, { key: "otp.length", value: 6 }),
        { status: 403 },
      );
      await m.updateSetting(staff, { key: "order.cancelMinutes", value: 30 });
      await m.updateSetting(staff, { key: "receipt.reminders", value: false });
      m.forgetSettings();
      assert.equal(await m.setting("order.cancelMinutes"), 30);
      assert.equal(await m.setting("receipt.reminders"), false);
      // التذكير اليومي موقوف: لا يُرسل شيء ولو كان الوقت مناسبًا.
      const { remindReceipts } = await import("../src/server/order-receipts");
      assert.equal(
        await remindReceipts(200, new Date("2026-11-30T09:00:00Z")),
        0,
      );
      const logged = (
        await pool.query(
          "SELECT count(*) AS n FROM jdatna.admin_audit_logs WHERE actor_id=$1 AND action='site.setting'",
          [(staff as { id: string }).id],
        )
      ).rows[0].n;
      assert.equal(Number(logged), 2);
    } finally {
      await pool.query(
        "DELETE FROM jdatna.site_settings WHERE key LIKE 'setting.%'",
      );
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=ANY($1::uuid[])",
        [ids],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        ids,
      ]);
      (await import("../src/server/admin-settings")).forgetSettings();
    }
  },
);
