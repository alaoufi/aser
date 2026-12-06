import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import {
  cityAr,
  deviceOf,
  inAppOf,
  networkOf,
  regionAr,
  sourceOf,
} from "../src/server/traffic";
import { parseCityLine } from "../src/server/geoip";

/** «مصادر الزوار والمناطق» (9.18.4.8، طلب المالك 2026-12-06 بعد إعلان تيك توك). */
const TIKTOK_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_35.1.0 JsSdk/2.0 NetType/4G Channel/App Store ByteLocale/ar Region/SA";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const hosts = ["jdatna.com", "jdtna.sa"];

test("the source comes from the ad link, the click id, the referrer or the in-app browser", () => {
  // رابط الإعلان بـ utm (أسماء مختصرة تُوحَّد).
  assert.deepEqual(
    sourceOf({
      utmSource: "TT",
      utmMedium: "paid",
      ua: ANDROID_CHROME,
      siteHosts: hosts,
    }),
    { source: "tiktok", paid: true, referrerHost: null, inApp: null },
  );
  // معرّف نقر إعلان تيك توك بلا utm.
  const tt = sourceOf({
    clickIds: ["ttclid"],
    ua: TIKTOK_UA,
    siteHosts: hosts,
  });
  assert.equal(tt.source, "tiktok");
  assert.equal(tt.paid, true);
  assert.equal(tt.inApp, "tiktok");
  // متصفح تيك توك وحده (منشور عادي لا إعلان): المصدر تيك توك، غير مدفوع.
  const organic = sourceOf({ ua: TIKTOK_UA, siteHosts: hosts });
  assert.equal(organic.source, "tiktok");
  assert.equal(organic.paid, false);
  // المرجع: بحث Google، وواتساب، ومواقع أخرى، ورابط من الموقع نفسه لا يُحسب مصدرًا.
  assert.equal(
    sourceOf({
      referrer: "https://www.google.com.sa/",
      ua: ANDROID_CHROME,
      siteHosts: hosts,
    }).source,
    "google",
  );
  assert.equal(
    sourceOf({
      referrer: "https://wa.me/",
      ua: ANDROID_CHROME,
      siteHosts: hosts,
    }).source,
    "whatsapp",
  );
  assert.equal(
    sourceOf({
      referrer: "https://example.org/x",
      ua: ANDROID_CHROME,
      siteHosts: hosts,
    }).source,
    "other",
  );
  assert.equal(
    sourceOf({
      referrer: "https://www.jdatna.com/browse",
      ua: ANDROID_CHROME,
      siteHosts: hosts,
    }).source,
    "direct",
  );
  assert.equal(
    sourceOf({ ua: ANDROID_CHROME, siteHosts: hosts, appSource: true }).source,
    "app",
  );
  assert.equal(inAppOf("Mozilla/5.0 Instagram 300.0"), "instagram");
  assert.equal(inAppOf("Mozilla/5.0 [FBAN/FBIOS;FBAV/450]"), "facebook");
});

test("devices, network types and Saudi region and city names", () => {
  assert.deepEqual(deviceOf(TIKTOK_UA), { device: "mobile", os: "ios" });
  assert.deepEqual(deviceOf(ANDROID_CHROME), {
    device: "mobile",
    os: "android",
  });
  assert.deepEqual(
    deviceOf(
      "Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    ),
    { device: "tablet", os: "android" },
  );
  assert.deepEqual(
    deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131"),
    { device: "desktop", os: "windows" },
  );
  assert.equal(networkOf("Saudi Telecom Company JSC"), "mobile");
  assert.equal(networkOf("Etihad Etisalat Company"), "mobile");
  assert.equal(networkOf("Zain Saudi Arabia"), "mobile");
  assert.equal(networkOf("Amazon.com, Inc."), "hosting");
  assert.equal(networkOf("DigitalOcean, LLC"), "hosting");
  assert.equal(networkOf("ByteDance Pte. Ltd."), "hosting");
  assert.equal(networkOf("Some Local ISP"), "isp");
  assert.equal(networkOf(null), "unknown");
  assert.equal(regionAr("Riyadh Region"), "منطقة الرياض");
  assert.equal(regionAr("Mecca Region"), "منطقة مكة المكرمة");
  assert.equal(regionAr("Eastern Province"), "المنطقة الشرقية");
  assert.equal(regionAr("Al-Qassim"), "منطقة القصيم");
  assert.equal(regionAr("Northern Borders Region"), "منطقة الحدود الشمالية");
  assert.equal(cityAr("Jeddah"), "جدة");
  assert.equal(cityAr("Al Khobar"), "الخبر");
  assert.equal(cityAr("Unknown Town"), "Unknown Town");
  assert.deepEqual(
    parseCityLine(
      '5.1.0.0,5.1.255.255,AS,SA,"Riyadh Region","Riyadh",24.7,46.7',
    ),
    {
      from: "5.1.0.0",
      to: "5.1.255.255",
      country: "SA",
      region: "Riyadh Region",
      city: "Riyadh",
    },
  );
  assert.equal(parseCityLine("bad line"), null);
});

test(
  "isolated traffic: sessions record source, Saudi region, engagement and the signup journey; the report classifies real, quick exits and suspicious",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), "geo-"));
    const csv = join(dir, "city.csv.gz");
    writeFileSync(
      csv,
      gzipSync(
        [
          "1.0.0.0,1.0.0.255,OC,AU,Queensland,Brisbane,-27,153",
          '5.1.0.0,5.1.255.255,AS,SA,"Riyadh Region","Riyadh",24.7,46.7',
          "5.2.0.0,5.2.255.255,AS,SA,Mecca Region,Jeddah,21.5,39.2",
          "2a00:1::,2a00:1::ffff,AS,SA,Eastern Province,Dammam,26.4,50.1",
        ].join("\n"),
      ),
    );
    process.env.GEOIP_CITY_CSV_GZ = csv;
    const { db } = await import("../src/server/db");
    const geo = await import("../src/server/geoip");
    const traffic = await import("../src/server/traffic");
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const admin = {
      id: randomUUID(),
      name: "مدير المصادر",
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role: "admin" as const,
      permissions: [] as string[],
    };
    const campaign = `حملة-${randomUUID().slice(0, 8)}`;
    const ids: string[] = [];
    const req = (ip: string, ua = TIKTOK_UA) =>
      new Request("http://127.0.0.1:3000/api/visits/session", {
        method: "POST",
        headers: {
          "x-forwarded-for": ip,
          "user-agent": ua,
          origin: "http://127.0.0.1:3000",
        },
      });
    try {
      await pool.query(
        "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at,permissions) VALUES($1,$2,$3,$4,now(),$5)",
        [admin.id, admin.name, admin.phone, admin.role, admin.permissions],
      );
      geo.resetGeoForTests();
      await pool.query(
        "DELETE FROM jdatna.site_settings WHERE key='geo:sa-month'",
      );
      await geo.ensureSaRanges();
      assert.deepEqual(await geo.saPlaceOf("5.1.2.3"), {
        region: "Riyadh Region",
        city: "Riyadh",
      });
      assert.deepEqual(await geo.saPlaceOf("2a00:1::5"), {
        region: "Eastern Province",
        city: "Dammam",
      });
      assert.equal(
        await geo.saPlaceOf("1.0.0.5"),
        null,
        "خارج السعودية لا يُحفظ",
      );
      assert.equal(await geo.saPlaceOf("10.0.0.1"), null);

      // زائر حقيقي من الرياض عبر إعلان تيك توك: يلمس ويتصفح ويسجّل.
      const real = randomUUID();
      ids.push(real);
      await traffic.recordVisitSession(req("5.1.2.3"), null, {
        id: real,
        kind: "start",
        path: "/?utm_source=x",
        utmSource: "tiktok",
        utmCampaign: campaign,
        clickIds: ["ttclid"],
      });
      await traffic.recordVisitSession(req("5.1.2.3"), null, {
        id: real,
        kind: "page",
        path: "/browse",
        active: 25,
        interactions: 6,
      });
      await traffic.recordVisitSession(req("5.1.2.3"), null, {
        id: real,
        kind: "step",
        step: "signup_opened",
      });
      await traffic.recordVisitSession(req("5.1.2.3"), null, {
        id: real,
        kind: "step",
        step: "otp_requested",
      });
      await traffic.recordVisitSession(req("5.1.2.3"), null, {
        id: real,
        kind: "step",
        step: "registered",
      });
      // خروج سريع من جدة: فتح وخرج.
      const quick = randomUUID();
      ids.push(quick);
      await traffic.recordVisitSession(req("5.2.9.9"), null, {
        id: quick,
        kind: "start",
        path: "/",
        utmSource: "tiktok",
        utmCampaign: campaign,
      });
      // تعذر طلب الرمز من جدة (سبب يظهر للإدارة).
      const failed = randomUUID();
      ids.push(failed);
      await traffic.recordVisitSession(req("5.2.1.1"), null, {
        id: failed,
        kind: "start",
        path: "/login",
        utmSource: "tiktok",
        utmCampaign: campaign,
        interactions: 2,
      });
      await traffic.recordVisitSession(req("5.2.1.1"), null, {
        id: failed,
        kind: "step",
        step: "otp_failed",
        error: "تعذر إرسال رمز التحقق",
      });
      // متصفح آلي معلن: مشكوك فيه.
      const bot = randomUUID();
      ids.push(bot);
      await traffic.recordVisitSession(req("5.1.9.9"), null, {
        id: bot,
        kind: "start",
        path: "/",
        utmSource: "tiktok",
        utmCampaign: campaign,
        webdriver: true,
        interactions: 50,
      });
      // نبضة لجلسة غير موجودة، أو مدخل غير صالح: تُتجاهل بلا خطأ.
      assert.deepEqual(
        await traffic.recordVisitSession(req("5.1.2.3"), null, {
          id: randomUUID(),
          kind: "beat",
        }),
        { ok: true },
      );
      assert.deepEqual(
        await traffic.recordVisitSession(req("5.1.2.3"), null, {
          id: "x",
          kind: "start",
        }),
        { ok: false },
      );

      const row = (
        await pool.query("SELECT * FROM jdatna.visit_sessions WHERE id=$1", [
          real,
        ])
      ).rows[0];
      assert.equal(row.source, "tiktok");
      assert.equal(row.paid, true);
      assert.equal(row.in_app, "tiktok");
      assert.equal(row.device, "mobile");
      assert.equal(row.os, "ios");
      assert.equal(row.country, "SA");
      assert.equal(row.region, "منطقة الرياض");
      assert.equal(row.city, "الرياض");
      assert.equal(row.landing, "/");
      assert.equal(row.pages, 2);
      assert.equal(row.active_seconds, 25);
      assert.equal(row.interactions, 6);
      assert.ok(row.registered_at);
      // لا عنوان IP محفوظ في أي عمود.
      assert.ok(!JSON.stringify(row).includes("5.1.2.3"));

      // تقرير الحملة: حقيقي واحد، وخروج سريع واحد، ومشكوك فيه واحد، وتعذر رمز واحد بسببه.
      await assert.rejects(
        traffic.adminTraffic(
          { ...admin, role: "staff", permissions: ["views"] } as never,
          {},
        ),
        { status: 403 },
      );
      const report = await traffic.adminTraffic(admin as never, {
        days: "1",
        source: "tiktok",
      });
      const mine = report.byCampaign.find((r) => r.key === campaign);
      assert.ok(mine);
      assert.equal(mine.sessions, 4);
      assert.equal(mine.real, 2, "الحقيقي: من تفاعل (المسجّل ومن تعذّر رمزه)");
      assert.equal(mine.bounce, 1);
      assert.equal(mine.suspicious, 1);
      assert.equal(mine.registered, 1);
      assert.equal(mine.otpFailed, 1);
      assert.ok(
        report.otpErrors.some((e) => e.key === "تعذر إرسال رمز التحقق"),
      );
      assert.ok(report.byRegion.some((r) => r.key === "منطقة الرياض"));
      assert.ok(report.byCity.some((r) => r.key === "جدة"));
      assert.ok(report.sources.includes("tiktok"));
    } finally {
      delete process.env.GEOIP_CITY_CSV_GZ;
      await pool.query(
        "DELETE FROM jdatna.visit_sessions WHERE id=ANY($1::uuid[])",
        [ids],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=$1", [admin.id]);
      await pool.end();
    }
  },
);
