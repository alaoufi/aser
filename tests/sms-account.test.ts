import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * حساب الرسائل النصية في «الإعدادات» (2026-12-01): للمدير العام وحده، والمفتاح مشفّر لا يُرجع،
 * والإرسال يستعمله، والرجوع يعيد إعداد الخادم.
 */
test(
  "the site's own SMS account is owner-only, stored encrypted, and used for sending",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const a = await import("../src/server/sms-account");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const ids: string[] = [];
    const user = async (role: string, permissions: string[]) => {
      const id = randomUUID();
      ids.push(id);
      await pool.query(
        "INSERT INTO jdatna.users(id,phone,name,role,phone_verified_at,permissions) VALUES($1,$2,'مدير',$3,now(),$4)",
        [
          id,
          "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
          role,
          permissions,
        ],
      );
      return { id, role, permissions } as never;
    };
    const token = "tq_" + randomUUID().replace(/-/g, "");
    try {
      const owner = await user("admin", []);
      const manager = await user("customer", ["settings"]);
      await assert.rejects(a.smsAccountStatus(manager), { status: 403 });
      await assert.rejects(
        a.saveSmsAccount(manager, { sender: "Jdatna", token }),
        { status: 403 },
      );
      assert.equal((await a.smsAccountStatus(owner)).source, "server");
      await assert.rejects(a.saveSmsAccount(owner, { sender: "Jdatna" }), {
        status: 400,
      });
      const saved = await a.saveSmsAccount(owner, { sender: "Jdatna", token });
      assert.equal(saved.source, "panel");
      assert.equal(saved.tokenHint, token.slice(-4));
      assert.ok(!JSON.stringify(saved).includes(token));
      // في القاعدة مشفّر، لا نصًا.
      const raw = (
        await pool.query(
          "SELECT value FROM jdatna.site_settings WHERE key='sms.token'",
        )
      ).rows[0].value as string;
      assert.ok(!raw.includes(token));
      a.forgetSmsAccount();
      const env = await a.smsEnv();
      assert.equal(env.SMS_WEBHOOK_TOKEN, token);
      assert.equal(env.SMS_SENDER, "Jdatna");
      assert.equal(env.SMS_PROVIDER, "taqnyat");
      // تغيير الاسم وحده يبقي المفتاح.
      await a.saveSmsAccount(owner, { sender: "JdatnaSA" });
      a.forgetSmsAccount();
      assert.equal((await a.smsEnv()).SMS_WEBHOOK_TOKEN, token);
      await assert.rejects(a.testSmsAccount(owner, { phone: "123" }), {
        status: 400,
      });
      // السجل بلا المفتاح.
      const logs = (
        await pool.query(
          "SELECT details::text AS d FROM jdatna.admin_audit_logs WHERE actor_id=$1 AND action='site.sms'",
          [(owner as { id: string }).id],
        )
      ).rows as { d: string }[];
      assert.equal(logs.length, 2);
      assert.ok(logs.every((l) => !l.d.includes(token)));
      assert.equal((await a.clearSmsAccount(owner)).source, "server");
      a.forgetSmsAccount();
      assert.notEqual((await a.smsEnv()).SMS_WEBHOOK_TOKEN, token);
    } finally {
      await pool.query(
        "DELETE FROM jdatna.site_settings WHERE key IN ('sms.sender','sms.token','sms.tokenHint')",
      );
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=ANY($1::uuid[])",
        [ids],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        ids,
      ]);
      a.forgetSmsAccount();
    }
  },
);
