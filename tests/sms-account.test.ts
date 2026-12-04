import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { presetOf, safeSmsUrl } from "../src/lib/sms-providers";
import { buildSmsRequest } from "../src/server/sms-account";

/**
 * حساب الرسائل النصية وتجهيزات المزوّد في «الإعدادات» (2026-12-01): قوالب تقنيات ويونيفونك ومسجات
 * و«مخصص»، والمفتاح مشفّر لا يُرجع، والإرسال يستعمل التجهيزات، والرجوع يعيد إعداد الخادم.
 */
const TO = "+966512345678";

test("each provider preset builds the request its API expects", () => {
  const taq = buildSmsRequest(
    { ...presetOf("taqnyat"), sender: "Jdatna" },
    "tok",
    TO,
    "مرحبا",
  );
  assert.equal(taq.url, "https://api.taqnyat.sa/v1/messages");
  assert.equal(
    (taq.init.headers as Record<string, string>).authorization,
    "Bearer tok",
  );
  assert.deepEqual(JSON.parse(taq.init.body), {
    recipients: ["966512345678"],
    body: "مرحبا",
    sender: "Jdatna",
  });
  const uni = buildSmsRequest(
    { ...presetOf("unifonic"), sender: "Jdatna" },
    "app-sid",
    TO,
    "مرحبا",
  );
  assert.equal(
    (uni.init.headers as Record<string, string>)["content-type"],
    "application/x-www-form-urlencoded",
  );
  const form = new URLSearchParams(uni.init.body);
  assert.equal(form.get("AppSid"), "app-sid");
  assert.equal(form.get("Recipient"), "966512345678");
  assert.equal(form.get("SenderID"), "Jdatna");
  const mse = buildSmsRequest(
    { ...presetOf("msegat"), sender: "Jdatna", user: "site-user" },
    "key",
    TO,
    "مرحبا",
  );
  assert.deepEqual(JSON.parse(mse.init.body), {
    numbers: "966512345678",
    msg: "مرحبا",
    userSender: "Jdatna",
    userName: "site-user",
    apiKey: "key",
  });
  // مخصص: ترويسة باسم يختاره المدير، وجوال محلي، وحقول ثابتة إضافية.
  const custom = buildSmsRequest(
    {
      ...presetOf("custom"),
      url: "https://sms.example.com/send",
      auth: "header",
      authName: "X-Api-Key",
      phone: "local",
      toField: "mobile",
      messageField: "text",
      senderField: "from",
      sender: "Jdatna",
      extra: "lang=ar\nunicode=1",
    },
    "k",
    TO,
    "مرحبا",
  );
  assert.equal(
    (custom.init.headers as Record<string, string>)["X-Api-Key"],
    "k",
  );
  assert.deepEqual(JSON.parse(custom.init.body), {
    lang: "ar",
    unicode: "1",
    mobile: "0512345678",
    text: "مرحبا",
    from: "Jdatna",
  });
});

test("the API address must be a public https host", () => {
  assert.equal(safeSmsUrl("https://api.taqnyat.sa/v1/messages"), true);
  for (const bad of [
    "http://api.taqnyat.sa/v1/messages",
    "https://127.0.0.1/send",
    "https://localhost/send",
    "https://user:pw@api.example.com/x",
    "https://api.example.com:8443/x",
    "https://db.internal/x",
    "https://[::1]/x",
    "not a url",
  ])
    assert.equal(safeSmsUrl(bad), false, bad);
});

test(
  "the site's SMS account is owner-only, stored encrypted, and used for sending",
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
    const config = { ...presetOf("taqnyat"), sender: "Jdatna" };
    try {
      const owner = await user("admin", []);
      const manager = await user("customer", ["settings"]);
      await assert.rejects(a.smsAccountStatus(manager), { status: 403 });
      await assert.rejects(a.saveSmsAccount(manager, { config, token }), {
        status: 403,
      });
      assert.equal((await a.smsAccountStatus(owner)).source, "server");
      await assert.rejects(a.saveSmsAccount(owner, { config }), {
        status: 400,
      });
      await assert.rejects(
        a.saveSmsAccount(owner, {
          config: { ...config, url: "https://127.0.0.1/x" },
          token,
        }),
        { status: 400 },
      );
      const saved = await a.saveSmsAccount(owner, { config, token });
      assert.equal(saved.source, "panel");
      assert.equal(saved.tokenHint, token.slice(-4));
      assert.ok(!JSON.stringify(saved).includes(token));
      const raw = (
        await pool.query(
          "SELECT value FROM jdatna.site_settings WHERE key='sms.token'",
        )
      ).rows[0].value as string;
      assert.ok(!raw.includes(token));
      // رسالة التجربة تُرسل بالتجهيزات والمفتاح المحفوظين.
      const calls: { url: string; init: RequestInit }[] = [];
      const ok: typeof fetch = async (url, init) => {
        calls.push({ url: String(url), init: init ?? {} });
        return new Response(JSON.stringify({ statusCode: 201 }), {
          status: 201,
        });
      };
      await a.testSmsAccount(owner, { phone: "0512345678" }, ok);
      assert.equal(calls[0].url, "https://api.taqnyat.sa/v1/messages");
      assert.equal(
        (calls[0].init.headers as Record<string, string>).authorization,
        `Bearer ${token}`,
      );
      // ردّ بلا علامة النجاح يُعدّ فشلًا.
      const refused: typeof fetch = async () =>
        new Response(JSON.stringify({ statusCode: 400 }), { status: 200 });
      await assert.rejects(
        a.testSmsAccount(owner, { phone: "0512345678" }, refused),
        { status: 502 },
      );
      // تغيير المزوّد والتجهيزات وحدها يبقي المفتاح.
      await a.saveSmsAccount(owner, {
        config: { ...presetOf("msegat"), sender: "Jdatna", user: "site" },
      });
      calls.length = 0;
      const msegat: typeof fetch = async (url, init) => {
        calls.push({ url: String(url), init: init ?? {} });
        return new Response(JSON.stringify({ code: "1" }), { status: 200 });
      };
      await a.testSmsAccount(owner, { phone: "0512345678" }, msegat);
      assert.equal(JSON.parse(String(calls[0].init.body)).apiKey, token);
      const logs = (
        await pool.query(
          "SELECT details::text AS d FROM jdatna.admin_audit_logs WHERE actor_id=$1 AND action='site.sms'",
          [(owner as { id: string }).id],
        )
      ).rows as { d: string }[];
      assert.ok(logs.length >= 3);
      assert.ok(logs.every((l) => !l.d.includes(token)));
      assert.equal((await a.clearSmsAccount(owner)).source, "server");
      // «ما أعرف API» (2026-12-04): تقنيات بلا مفتاح يستعمل مفتاح الخادم، فيتغير اسم المرسل وحده.
      const env = {
        p: process.env.SMS_PROVIDER,
        t: process.env.SMS_WEBHOOK_TOKEN,
      };
      process.env.SMS_PROVIDER = "taqnyat";
      process.env.SMS_WEBHOOK_TOKEN = "server_" + token;
      try {
        assert.equal((await a.smsAccountStatus(owner)).serverKey, true);
        const viaServer = await a.saveSmsAccount(owner, {
          config: { ...presetOf("taqnyat"), sender: "jdtna.sa" },
        });
        assert.equal(viaServer.source, "panel");
        assert.equal(viaServer.tokenHint, "مفتاح الخادم");
        calls.length = 0;
        await a.testSmsAccount(owner, { phone: "0512345678" }, ok);
        const sent = calls[0].init;
        assert.equal(
          (sent.headers as Record<string, string>).authorization,
          `Bearer server_${token}`,
        );
        assert.equal(JSON.parse(String(sent.body)).sender, "jdtna.sa");
        // مزوّد آخر بلا مفتاح يبقى مرفوضًا.
        await a.clearSmsAccount(owner);
        await assert.rejects(
          a.saveSmsAccount(owner, {
            config: { ...presetOf("msegat"), sender: "Jdatna", user: "site" },
          }),
          { status: 400 },
        );
      } finally {
        if (env.p === undefined) delete process.env.SMS_PROVIDER;
        else process.env.SMS_PROVIDER = env.p;
        if (env.t === undefined) delete process.env.SMS_WEBHOOK_TOKEN;
        else process.env.SMS_WEBHOOK_TOKEN = env.t;
      }
    } finally {
      await pool.query(
        "DELETE FROM jdatna.site_settings WHERE key IN ('sms.config','sms.sender','sms.token','sms.tokenHint')",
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
