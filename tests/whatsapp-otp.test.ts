import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { normalizePhone } from "../src/server/security";
import { sendWhatsAppOtp, whatsappOtpPayload } from "../src/server/whatsapp";

/** أرقام العالم (قرار المالك 2026-12-08): مع رمز الدولة، والسعودي كما هو. */
test("international numbers with a country code are accepted in E.164", () => {
  assert.equal(normalizePhone("+971 50 123 4567"), "+971501234567");
  assert.equal(normalizePhone("00201001234567"), "+201001234567");
  assert.equal(normalizePhone("+1 (415) 555-0100"), "+14155550100");
  assert.equal(normalizePhone("0501234567"), "+966501234567");
  // سعودي غير جوال، وقصير، وبلا رمز دولة: مرفوض.
  for (const bad of [
    "+966112345678",
    "+12345",
    "0712345678",
    "ali+971501234567",
  ])
    assert.throws(() => normalizePhone(bad), bad);
});

test("the WhatsApp template carries the code in the body and the copy-code button", () => {
  const p = whatsappOtpPayload("+971501234567", "482913");
  assert.equal(p.to, "971501234567");
  assert.equal(p.template.name, "otp_login");
  assert.equal(p.template.language.code, "ar");
  assert.deepEqual(p.template.components[0].parameters, [
    { type: "text", text: "482913" },
  ]);
  assert.equal(p.template.components[1].sub_type, "url");
  assert.deepEqual(p.template.components[1].parameters, [
    { type: "text", text: "482913" },
  ]);
  assert.throws(() => whatsappOtpPayload("+971501234567", "12ab"));
});

test("sending uses the Graph API with the server token, and fails closed", async () => {
  const prior = {
    t: process.env.WHATSAPP_TOKEN,
    id: process.env.WHATSAPP_PHONE_NUMBER_ID,
  };
  try {
    delete process.env.WHATSAPP_TOKEN;
    await assert.rejects(sendWhatsAppOtp("+966501234567", "123456"));
    process.env.WHATSAPP_TOKEN = "mock-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";
    let seen: { url: string; auth: string; body: any } | null = null;
    const ok = (async (url: string, init: RequestInit) => {
      seen = {
        url,
        auth: String((init.headers as Record<string, string>).Authorization),
        body: JSON.parse(String(init.body)),
      };
      return Response.json({ messages: [{ id: "wamid.1" }] });
    }) as unknown as typeof fetch;
    assert.equal(
      await sendWhatsAppOtp("+966501234567", "123456", ok),
      "wamid.1",
    );
    assert.match(
      seen!.url,
      /^https:\/\/graph\.facebook\.com\/v\d+\.\d\/1234567890\/messages$/,
    );
    assert.equal(seen!.auth, "Bearer mock-token");
    assert.equal(seen!.body.to, "966501234567");
    const fail = (async () =>
      Response.json(
        { error: { code: 131026 } },
        { status: 400 },
      )) as unknown as typeof fetch;
    await assert.rejects(sendWhatsAppOtp("+966501234567", "123456", fail));
  } finally {
    if (prior.t === undefined) delete process.env.WHATSAPP_TOKEN;
    else process.env.WHATSAPP_TOKEN = prior.t;
    if (prior.id === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    else process.env.WHATSAPP_PHONE_NUMBER_ID = prior.id;
  }
});

test(
  "WhatsApp codes: 4 digits, 10 minutes, off until enabled; foreign numbers only via WhatsApp; 5 tries per code; locked 30 minutes after 10 failures a day",
  { skip: process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL },
  async () => {
    const { hash, requestOtp, verifyOtp } = await import("../src/server/auth");
    const { db } = await import("../src/server/db");
    const { forgetSettings } = await import("../src/server/admin-settings");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS name")).rows[0].name,
      /^jdatna_test_/,
    );
    const overrides: Record<string, string> = {
      SMS_PROVIDER: "webhook",
      SMS_WEBHOOK_URL: "https://sms.invalid/send",
      SMS_ALLOWED_HOSTS: "sms.invalid",
      SMS_WEBHOOK_TOKEN: "mock-only",
      SMS_VERIFIED: "true",
      PRIVATE_STORAGE_VERIFIED: "true",
      OTP_HASH_SECRET: "wa-test-secret-" + randomUUID(),
      S3_BUCKET: "test",
      S3_REGION: "test",
      S3_ACCESS_KEY_ID: "test",
      S3_SECRET_ACCESS_KEY: "test",
      DOCUMENT_ENCRYPTION_KEY:
        process.env.DOCUMENT_ENCRYPTION_KEY ?? "a".repeat(64),
      WHATSAPP_TOKEN: "mock-token",
      WHATSAPP_PHONE_NUMBER_ID: "1234567890",
    };
    const prior = Object.fromEntries(
      Object.keys(overrides).map((k) => [k, process.env[k]]),
    );
    const originalFetch = globalThis.fetch;
    const foreign =
      "+97150" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0");
    const saudi =
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    let sent: { to: string; code: string } | null = null;
    try {
      Object.assign(process.env, overrides);
      globalThis.fetch = (async (url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body));
        if (String(url).startsWith("https://graph.facebook.com/")) {
          sent = {
            to: body.to,
            code: body.template.components[0].parameters[0].text,
          };
          return Response.json({ messages: [{ id: "wamid.test" }] });
        }
        return Response.json({ accepted: true });
      }) as unknown as typeof fetch;
      await pool.query(
        "DELETE FROM jdatna.site_settings WHERE key='setting.otp.whatsapp'",
      );
      forgetSettings();
      // مطفأ: واتساب مرفوض، والرقم الأجنبي بلا قناة.
      await assert.rejects(requestOtp(saudi, "signup", "wa-src", "whatsapp"), {
        status: 400,
      });
      await assert.rejects(requestOtp(foreign, "signup", "wa-src", "sms"), {
        status: 400,
      });
      await pool.query(
        "INSERT INTO jdatna.site_settings(key,value) VALUES('setting.otp.whatsapp','on') ON CONFLICT(key) DO UPDATE SET value='on'",
      );
      forgetSettings();
      const { challengeId } = await requestOtp(
        foreign,
        "signup",
        "wa-src",
        "whatsapp",
      );
      assert.equal(sent!.to, foreign.slice(1));
      assert.match(sent!.code, /^\d{4}$/);
      const row = (
        await pool.query(
          "SELECT round(extract(epoch FROM expires_at-now())/60) AS m FROM jdatna.otp_challenges WHERE id=$1",
          [challengeId],
        )
      ).rows[0];
      assert.equal(Number(row.m), 10);
      const done = await verifyOtp(
        challengeId,
        sent!.code,
        "عضو من الخارج",
        "signup",
      );
      assert.equal(done?.user.phone, foreign);

      // خمس محاولات خاطئة، ثم السادسة مرفوضة ولو كان الرمز صحيحًا.
      const clear = () =>
        pool.query(
          "DELETE FROM jdatna.rate_limits WHERE key LIKE 'otp-wa-phone:%' OR key LIKE 'otp-phone%' OR key LIKE 'otp-wa-source:%' OR key LIKE 'verify%'",
        );
      await clear();
      const second = await requestOtp(saudi, "signup", "wa-src", "whatsapp");
      const right = sent!.code;
      const wrong = right === "0000" ? "1111" : "0000";
      for (let i = 0; i < 5; i++)
        assert.equal(
          await verifyOtp(
            second.challengeId,
            wrong,
            "س",
            "signup",
            undefined,
            "wa-src",
          ),
          null,
        );
      assert.equal(
        await verifyOtp(
          second.challengeId,
          right,
          "س",
          "signup",
          undefined,
          "wa-src",
        ),
        null,
      );
      // عشر محاولات فاشلة في اليوم (5 سبقت): الجوال مقفل نصف ساعة، فلا رمز جديد ولا تحقق.
      for (let n = 0; n < 5; n++) {
        await clear();
        const c = await requestOtp(saudi, "signup", "wa-src-" + n, "whatsapp");
        const last = sent as { to: string; code: string } | null;
        const bad: string = last?.code === "0000" ? "1111" : "0000";
        assert.equal(
          await verifyOtp(
            c.challengeId,
            bad,
            "س",
            "signup",
            undefined,
            "wa-src-" + n,
          ),
          null,
        );
      }
      await clear();
      await assert.rejects(requestOtp(saudi, "reset", "wa-src-x", "whatsapp"), {
        status: 429,
      });
      const lock = (
        await pool.query(
          "SELECT round(extract(epoch FROM reset_at-now())/60) AS m FROM jdatna.rate_limits WHERE key=$1",
          ["otp-lock:" + hash(saudi)],
        )
      ).rows[0];
      assert.equal(Number(lock.m), 30);
    } finally {
      globalThis.fetch = originalFetch;
      for (const [k, v] of Object.entries(prior))
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      await pool.query(
        "DELETE FROM jdatna.site_settings WHERE key='setting.otp.whatsapp'",
      );
      forgetSettings();
      await pool.query(
        "DELETE FROM jdatna.otp_challenges WHERE phone=ANY($1)",
        [[foreign, saudi]],
      );
      await pool.query(
        "DELETE FROM jdatna.sessions WHERE user_id IN (SELECT id FROM jdatna.users WHERE phone=$1)",
        [foreign],
      );
      await pool.query("DELETE FROM jdatna.users WHERE phone=$1", [foreign]);
    }
  },
);
