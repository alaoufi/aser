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
  assert.equal(parseSetting("otp.length", "6"), 6);
  assert.equal(parseSetting("otp.length", "9"), 4);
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
      // عدد أرقام الرمز في تبويب «الرسائل النصية»: للمدير العام وحده، ومن القائمة فقط.
      await assert.rejects(
        m.updateSetting(staff, { key: "otp.length", value: 6 }),
        { status: 403 },
      );
      const owner = await user([]);
      await pool.query("UPDATE jdatna.users SET role='admin' WHERE id=$1", [
        (owner as { id: string }).id,
      ]);
      const boss = { ...(owner as object), role: "admin" } as never;
      await assert.rejects(
        m.updateSetting(boss, { key: "otp.length", value: 9 }),
        { status: 400 },
      );
      // القيمة نفسها (الأصل) فلا تتأثر الاختبارات المتوازية.
      await m.updateSetting(boss, { key: "otp.length", value: 4 });
      // قيم لا تعتمد عليها الاختبارات الأخرى التي تعمل معه على القاعدة نفسها (آخر ساعة للتذكير،
      // والتذكير مفعّل كما هو): تغيير مهلة الإلغاء أو إيقاف التذكير هنا كان يربك اختبارات الطلبات المتوازية.
      await m.updateSetting(staff, { key: "receipt.remindTo", value: 22 });
      await m.updateSetting(staff, { key: "receipt.reminders", value: true });
      m.forgetSettings();
      assert.equal(await m.setting("receipt.remindTo"), 22);
      assert.equal(await m.setting("receipt.reminders"), true);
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
