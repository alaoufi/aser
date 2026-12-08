import { test, expect, type Page } from "@playwright/test";

/**
 * علم دولة العضو ومعالمها خلفيةً كبيرة شفافة لرأس الموقع (طلب المالك 2026-12-08): للعضو من رمز رقم جواله،
 * وللزائر قبل التسجيل من عنوانه. السعودي يرى الموقع كما هو.
 */
const member = (phone: string) => ({
  user: { id: "country-member", name: "عضو", phone, role: "customer" },
  registrationOpen: true,
});
const header = (page: Page) => page.locator("header.site-header");
const background = (page: Page) =>
  header(page).evaluate((el) => getComputedStyle(el).backgroundImage);

test("a member with a UAE number sees the UAE flag and landmarks behind the header", async ({
  page,
}, info) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: member("+971501234567") }),
  );
  await page.goto("/");
  await expect(header(page)).toHaveAttribute("data-country", "AE");
  await expect.poll(() => background(page)).toContain("/flags/AE");
  expect(await background(page)).toContain("data:image/svg+xml");
  await expect(page.getByTestId("country-backdrop")).toHaveText(
    "علم الإمارات العربية المتحدة",
  );
  // العلم يُخدم صورة SVG ممتدة.
  const res = await page.request.get("/flags/AE");
  expect(res.headers()["content-type"]).toContain("image/svg+xml");
  expect(await res.text()).toContain('preserveAspectRatio="none"');
  expect((await page.request.get("/flags/ZZ")).status()).toBe(404);
  await header(page).screenshot({ path: info.outputPath("header-ae.png") });
});

test("a Saudi member and a visitor from Saudi Arabia see the header as before", async ({
  page,
}, info) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: member("+966501234567") }),
  );
  await page.goto("/");
  await expect(header(page).locator(".brand")).toBeVisible();
  await expect(header(page)).not.toHaveAttribute("data-country", /.+/);
  expect(await background(page)).not.toContain("/flags/");
  await header(page).screenshot({ path: info.outputPath("header-sa.png") });
});

test("a country without drawn landmarks still shows its flag in the background", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: member("+254712345678") }),
  );
  await page.goto("/");
  await expect(header(page)).toHaveAttribute("data-country", "KE");
  await expect.poll(() => background(page)).toContain("/flags/KE");
  expect(await background(page)).not.toContain("data:image/svg+xml");
});

test("a visitor before signup gets the country of their address, asked once a session", async ({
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
  await expect(header(page)).toHaveAttribute("data-country", "EG");
  await page.goto("/browse");
  await expect(header(page)).toHaveAttribute("data-country", "EG");
  expect(asked).toBe(1);
  // زائر جديد من داخل المملكة: لا علم ولا خلفية.
  await page.evaluate(() => sessionStorage.clear());
  country = "SA";
  await page.reload();
  await expect.poll(() => asked).toBe(2);
  await expect(header(page)).not.toHaveAttribute("data-country", /.+/);
});
