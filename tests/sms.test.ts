import assert from "node:assert/strict";
import test from "node:test";
import { sendSms, smsTransportConfigured } from "../src/server/sms";
import { otpMessage } from "../src/server/auth";
import { createOtp } from "../src/server/otp";
const env = {
  SMS_PROVIDER: "taqnyat",
  SMS_WEBHOOK_URL: "https://api.taqnyat.sa/v1/messages",
  SMS_WEBHOOK_TOKEN: "test-token",
  SMS_SENDER: "approved-sender",
};
test("registration transport receives exact brand wording and four-digit OTP", async () => {
  let delivered = "";
  await sendSms(
    "+966500000000",
    await otpMessage(createOtp()),
    env,
    async (_url, init) => {
      delivered = JSON.parse(String(init?.body)).body;
      return new Response(
        JSON.stringify({
          statusCode: 201,
          messageId: 123,
          accepted: "[966500000000,]",
          rejected: "[]",
        }),
        { status: 201 },
      );
    },
  );
  assert.match(
    delivered,
    /^رمز التحقق الخاص بك هو: \d{4}\nلا تشارك الرمز مع شخص آخر\ntrbhh\.sa$/,
  );
});
test("Taqnyat sends Saudi recipient and approved sender, accepts documented receipt", async () => {
  let called = false;
  await sendSms("+966500000000", "test", env, async (url, init) => {
    called = true;
    assert.equal(String(url), env.SMS_WEBHOOK_URL);
    assert.equal(init?.redirect, "error");
    assert.equal(
      new Headers(init?.headers).get("authorization"),
      "Bearer test-token",
    );
    assert.deepEqual(JSON.parse(String(init?.body)), {
      recipients: ["966500000000"],
      body: "test",
      sender: "approved-sender",
    });
    return new Response(
      JSON.stringify({
        statusCode: 201,
        messageId: 123,
        accepted: "[966500000000,]",
        rejected: "[]",
      }),
      { status: 201 },
    );
  });
  assert.equal(called, true);
});
test("Taqnyat fails closed on HTTP200 application rejection, invalid receipt and redirect", async () => {
  for (const [status, body] of [
    [200, { statusCode: 400, message: "test-token" }],
    [201, { statusCode: 201 }],
    [302, {}],
    [401, {}],
  ] as const) {
    await assert.rejects(
      sendSms(
        "+966500000000",
        "test",
        env,
        async () => new Response(JSON.stringify(body), { status }),
      ),
      /^Error: SMS rejected$/,
    );
  }
});
test("Provider secrets cannot be sent to a different URL or unrecognized provider", async () => {
  for (const overrides of [
    { SMS_WEBHOOK_URL: "https://evil.invalid/send" },
    { SMS_WEBHOOK_URL: "https://api.taqnyat.sa/v1/messages?token=x" },
    { SMS_PROVIDER: "unknown" },
    { SMS_SENDER: "" },
  ]) {
    const config = { ...env, ...overrides };
    assert.equal(smsTransportConfigured(config), false);
    await assert.rejects(
      sendSms("+966500000000", "test", config, async () => {
        throw new Error("must not fetch");
      }),
    );
  }
});

/* «نصوص الموقع» (طلب المالك 2026-12-01): رسالة الرمز تُعدَّل من اللوحة، والنص بلا {code} يعود للأصل. */
test(
  "the OTP SMS wording comes from the site texts and always carries the code",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { resetMessageTexts } = await import("../src/server/messages");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const set = async (value: string) => {
      await pool.query(
        `INSERT INTO jdatna.site_settings(key,value) VALUES('text:sms.otp',$1)
         ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`,
        [value],
      );
      resetMessageTexts();
    };
    try {
      await set("رمزك {code} صالح دقائق");
      assert.equal(await otpMessage("0815"), "رمزك 0815 صالح دقائق");
      await set("رسالة بلا رمز");
      assert.equal(
        await otpMessage("0815"),
        "رمز التحقق الخاص بك هو: 0815\nلا تشارك الرمز مع شخص آخر\ntrbhh.sa",
      );
    } finally {
      await pool.query(
        "DELETE FROM jdatna.site_settings WHERE key='text:sms.otp'",
      );
      resetMessageTexts();
    }
  },
);
