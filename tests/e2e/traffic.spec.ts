import { expect, test, type Page } from "@playwright/test";

/**
 * «مصادر الزوار والمناطق» (طلب المالك 2026-12-06): المتصفح يرسل المصدر من رابط الإعلان، والصفحات،
 * والتفاعل؛ وقسم الإدارة يعرض الحقيقي والخروج السريع والمشكوك فيه بالمصدر والمنطقة. ردود محاكاة.
 */
test("the browser reports the ad source, each page and the engagement of a visit", async ({
  page,
}) => {
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/visits/session", (r) => {
    sent.push(r.request().postDataJSON());
    return r.fulfill({ json: { ok: true } });
  });
  await page.goto("/?utm_source=tiktok&utm_campaign=eid&ttclid=abc123");
  await expect
    .poll(() => sent.find((b) => b.kind === "start"))
    .toMatchObject({
      kind: "start",
      path: "/",
      utmSource: "tiktok",
      utmCampaign: "eid",
      clickIds: ["ttclid"],
      webdriver: true,
    });
  const id = sent.find((b) => b.kind === "start")?.id;
  // تفاعل: أول لمسة تُرسل فورًا.
  await page.mouse.click(5, 300);
  await expect
    .poll(() =>
      sent.find((b) => b.kind === "beat" && Number(b.interactions) >= 1),
    )
    .toBeTruthy();
  // التنقل داخل الموقع: صفحة في الجلسة نفسها، لا جلسة جديدة.
  await page.evaluate(() => {
    history.pushState(null, "", "/about");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await page.goto("/about");
  await expect
    .poll(
      () => sent.filter((b) => b.kind === "page" && b.path === "/about").length,
    )
    .toBeGreaterThan(0);
  expect(sent.filter((b) => b.kind === "start")).toHaveLength(1);
  expect(sent.every((b) => b.id === id)).toBe(true);
});

const metrics = (
  sessions: number,
  real: number,
  bounce: number,
  suspicious: number,
  extra: Record<string, number> = {},
) => ({
  sessions,
  visitors: sessions - 1,
  real,
  bounce,
  suspicious,
  avgSeconds: 48,
  signupOpened: 0,
  otpRequested: 0,
  otpFailed: 0,
  registered: 0,
  ...extra,
});
const report = {
  days: 7,
  source: "",
  sources: ["direct", "google", "tiktok"],
  totals: metrics(412, 133, 251, 28, {
    signupOpened: 9,
    otpRequested: 6,
    otpFailed: 1,
    registered: 4,
  }),
  bySource: [
    {
      key: "tiktok",
      ...metrics(352, 104, 226, 22, { signupOpened: 7, registered: 3 }),
    },
    {
      key: "google",
      ...metrics(31, 19, 12, 0, { signupOpened: 2, registered: 1 }),
    },
    { key: "direct", ...metrics(29, 10, 13, 6) },
  ],
  byRegion: [
    { key: "منطقة الرياض", ...metrics(160, 61, 92, 7, { registered: 2 }) },
    { key: "منطقة مكة المكرمة", ...metrics(98, 31, 63, 4, { registered: 1 }) },
    { key: "المنطقة الشرقية", ...metrics(54, 20, 33, 1, { registered: 1 }) },
    { key: "منطقة القصيم", ...metrics(21, 9, 12, 0) },
  ],
  byCity: [
    { key: "الرياض", ...metrics(150, 58, 86, 6) },
    { key: "جدة", ...metrics(70, 22, 46, 2) },
    { key: "الدمام", ...metrics(30, 12, 18, 0) },
  ],
  byCountry: [
    { key: "SA", ...metrics(380, 128, 240, 12) },
    { key: "US", ...metrics(18, 1, 3, 14) },
  ],
  byDevice: [
    { key: "mobile·ios", ...metrics(240, 80, 150, 10) },
    { key: "mobile·android", ...metrics(150, 50, 95, 5) },
  ],
  byInApp: [
    { key: "tiktok", ...metrics(330, 96, 214, 20) },
    { key: "browser", ...metrics(82, 37, 37, 8) },
  ],
  byNetwork: [
    { key: "mobile", ...metrics(360, 125, 230, 5) },
    { key: "hosting", ...metrics(23, 0, 0, 23) },
  ],
  byCampaign: [{ key: "eid", ...metrics(300, 90, 192, 18) }],
  byDay: [{ key: "2026-12-06", ...metrics(412, 133, 251, 28) }],
  byHour: [
    { key: 21, ...metrics(80, 31, 45, 4) },
    { key: 22, ...metrics(70, 26, 40, 4) },
  ],
  otpErrors: [{ key: "تعذر إرسال رمز التحقق", n: 1 }],
};

async function asAdmin(page: Page) {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "a",
          name: "المدير",
          phone: "+966500000009",
          role: "admin",
        },
        registrationOpen: true,
      },
    }),
  );
  await page.route("**/api/admin/producers/pending", (r) =>
    r.fulfill({ json: { count: 0 } }),
  );
  await page.route("**/api/admin/menu-layout", (r) =>
    r.fulfill({ json: { layout: null } }),
  );
  await page.route("**/api/admin/inbox/count", (r) =>
    r.fulfill({ json: { open: 0 } }),
  );
}

test("the admin traffic page shows real visitors, quick exits and suspicious ones by source and region", async ({
  page,
}, info) => {
  await asAdmin(page);
  const asked: string[] = [];
  await page.route("**/api/admin/traffic?**", (r) => {
    asked.push(new URL(r.request().url()).search);
    return r.fulfill({ json: report });
  });
  await page.goto("/admin/traffic");
  await expect(page.getByText("حقيقي متفاعل").first()).toBeVisible();
  const totals = page.locator("dl");
  await expect(totals).toContainText("412");
  await expect(totals).toContainText("133");
  await expect(page.getByRole("region", { name: "المصادر" })).toContainText(
    "تيك توك",
  );
  await expect(
    page.getByRole("region", { name: "مناطق المملكة" }),
  ).toContainText("منطقة الرياض");
  await expect(page.getByRole("region", { name: "الدول" })).toContainText(
    "السعودية",
  );
  await expect(page.getByRole("region", { name: "نوع الشبكة" })).toContainText(
    "مركز بيانات",
  );
  await expect(
    page.getByRole("region", { name: "رحلة التسجيل" }),
  ).toContainText("تعذر إرسال رمز التحقق");
  await expect(
    page.getByRole("region", { name: "ملاحظات للتسويق" }),
  ).toContainText("منطقة الرياض");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `test-results/admin-traffic-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByLabel("الفترة").selectOption("30");
  await page.getByLabel("المصدر").selectOption("tiktok");
  await expect.poll(() => asked.at(-1)).toBe("?days=30&source=tiktok");
});
