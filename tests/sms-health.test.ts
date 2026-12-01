import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { presetOf } from "../src/lib/sms-providers";
import { buildHealthRequest } from "../src/server/sms-account";
import { decideSmsHealth, type SmsHealth } from "../src/server/sms-health";

/**
 * رصد خدمة الرسائل النصية (2026-12-01): فشلان متتاليان يفتحان انقطاعًا من أول فشل، والنجاح يغلقه
 * بمدته، وفحص الربط بلا رسالة لكل مزوّد، وجدول الانقطاعات للمدير العام.
 */
const empty: SmsHealth = {
  ok: null,
  at: null,
  lastOkAt: null,
  failures: 0,
  reason: "",
  by: null,
};

test("two failures in a row open an outage from the first, and success closes it with its length", () => {
  const t0 = new Date("2026-12-01T10:00:00Z");
  const t1 = new Date("2026-12-01T10:15:00Z");
  const t2 = new Date("2026-12-01T10:30:00Z");
  const t3 = new Date("2026-12-01T11:10:00Z");
  const a = decideSmsHealth(empty, false, "check", "لا رد", t0);
  assert.equal(a.action, null); // فشل واحد لا يُعد انقطاعًا
  const b = decideSmsHealth(a.next, false, "check", "لا رد", t1);
  assert.equal(b.action, "open");
  assert.equal(b.startedAt?.toISOString(), t0.toISOString());
  const c = decideSmsHealth(b.next, false, "send", "فشل", t2, t0);
  assert.equal(c.action, "bump");
  const d = decideSmsHealth(c.next, true, "check", "", t3, t0);
  assert.equal(d.action, "close");
  assert.equal(d.minutes, 70);
  assert.equal(d.next.ok, true);
  assert.equal(d.next.failures, 0);
  // نجاح بين فشلين يكسر السلسلة.
  const e = decideSmsHealth(a.next, true, "send", "", t1);
  assert.equal(e.action, null);
  assert.equal(decideSmsHealth(e.next, false, "send", "x", t2).action, null);
});

test("the link check asks the provider without sending a message", () => {
  const taq = buildHealthRequest(presetOf("taqnyat"), "tok");
  assert.equal(taq.url, "https://api.taqnyat.sa/account/balance");
  assert.equal(taq.init.method, "GET");
  assert.equal(
    (taq.init.headers as Record<string, string>).authorization,
    "Bearer tok",
  );
  const mse = buildHealthRequest(
    { ...presetOf("msegat"), user: "site" },
    "key",
  );
  assert.equal(mse.init.method, "POST");
  assert.deepEqual(JSON.parse(String(mse.init.body)), {
    apiKey: "key",
    userName: "site",
  });
  const uni = buildHealthRequest(presetOf("unifonic"), "sid");
  assert.equal(new URLSearchParams(String(uni.init.body)).get("AppSid"), "sid");
});

test(
  "the outage table is owner-only and reports each outage's length and the month's total",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const h = await import("../src/server/sms-health");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const id = randomUUID();
    const owner = { id: randomUUID(), role: "admin", permissions: [] } as never;
    const manager = {
      id: randomUUID(),
      role: "customer",
      permissions: ["settings"],
    } as never;
    try {
      await assert.rejects(h.smsHealthStatus(manager), { status: 403 });
      await pool.query(
        `INSERT INTO jdatna.sms_outages(id,provider,started_at,ended_at,detected_by,reason,failures)
         VALUES($1,'اختبار',now()-interval '50 minutes',now()-interval '5 minutes','check','لا رد',3)`,
        [id],
      );
      const s = await h.smsHealthStatus(owner);
      const row = s.outages.find((o: { id: string }) => o.id === id);
      assert.equal(row.minutes, 45);
      assert.equal(row.detectedBy, "check");
      assert.ok(s.month.minutes >= 45);
    } finally {
      await pool.query("DELETE FROM jdatna.sms_outages WHERE id=$1", [id]);
    }
  },
);
