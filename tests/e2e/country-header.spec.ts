import { test, expect } from "@playwright/test";

/** علم دولة العضو ومعالمها في رأس الموقع (طلب المالك 2026-12-08)، من رمز رقم جواله. */
const member = (phone: string) => ({
  user: { id: "country-member", name: "عضو", phone, role: "customer" },
  registrationOpen: true,
});

test("a member with a UAE number sees the UAE flag and landmarks in the header", async ({
  page,
}, info) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: member("+971501234567") }),
  );
  await page.goto("/");
  // العلم كبير شفاف يملأ خلفية الرأس، وفوقه المعالم.
  const backdrop = page.locator("header.site-header .country-backdrop");
  await expect(backdrop).toHaveAttribute("data-country", "AE");
  await expect(backdrop).toHaveAttribute(
    "aria-label",
    "علم الإمارات العربية المتحدة",
  );
  const flag = backdrop.locator(".country-backdrop-flag");
  expect(
    await flag.evaluate((el) => getComputedStyle(el).backgroundImage),
  ).toContain("/flags/AE");
  const box = await flag.boundingBox();
  const head = await page.locator("header.site-header").boundingBox();
  expect(box!.width).toBeGreaterThan(head!.width * 0.95);
  await expect(backdrop.locator(".country-backdrop-landmark")).toHaveCount(1);
  // الخلفية لا تعترض الضغط على روابط الرأس.
  expect(
    await backdrop.evaluate((el) => getComputedStyle(el).pointerEvents),
  ).toBe("none");
  // العلم يُخدم صورة SVG.
  const res = await page.request.get("/flags/AE");
  expect(res.headers()["content-type"]).toContain("image/svg+xml");
  expect((await page.request.get("/flags/ZZ")).status()).toBe(404);
  await page
    .locator("header.site-header")
    .screenshot({ path: info.outputPath("header-ae.png") });
});

test("a Saudi member and a visitor see the header as before", async ({
  page,
}, info) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: member("+966501234567") }),
  );
  await page.goto("/");
  await expect(page.locator("header.site-header .brand")).toBeVisible();
  await expect(page.locator(".country-backdrop")).toHaveCount(0);
  await page
    .locator("header.site-header")
    .screenshot({ path: info.outputPath("header-sa.png") });
});

test("a country without drawn landmarks still shows its flag in the background", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: member("+254712345678") }),
  );
  await page.goto("/");
  const backdrop = page.locator(".country-backdrop");
  await expect(backdrop).toHaveAttribute("data-country", "KE");
  await expect(backdrop.locator(".country-backdrop-landmark")).toHaveCount(0);
});

test("a visitor before signup gets the country of their address; a Saudi address changes nothing", async ({
  page,
}) => {
  let asked = 0;
  let country = "EG";
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { user: null, registrationOpen: true } }),
  );
  await page.route("**/api/visitor-country", (r) => {
    asked++;
    return r.fulfill({ json: { country } });
  });
  await page.goto("/");
  await expect(page.locator(".country-backdrop")).toHaveAttribute(
    "data-country",
    "EG",
  );
  // مرة واحدة في الجلسة.
  await page.goto("/browse");
  await expect(page.locator(".country-backdrop")).toHaveCount(1);
  expect(asked).toBe(1);
  // زائر جديد من داخل المملكة: لا علم ولا خلفية.
  await page.evaluate(() => sessionStorage.clear());
  country = "SA";
  await page.reload();
  // إعادة التحميل تبدأ ذاكرة الصفحة من جديد، فيُسأل الخادم مرة ثانية.
  await expect.poll(() => asked).toBe(2);
  await expect(page.locator(".country-backdrop")).toHaveCount(0);
});
