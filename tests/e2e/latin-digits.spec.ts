import { expect, test } from "@playwright/test";

/**
 * قرار المالك 2026-11-29: الأرقام في كل الموقع والإدارة لاتينية (123) لا هندية (١٢٣).
 * النص الظاهر في الصفحات العامة لا يحوي ٠-٩ ولا ۰-۹.
 */
const pages = [
  "/",
  "/browse",
  "/offers",
  "/table",
  "/about",
  "/guide",
  "/no-such-page",
];

for (const path of pages)
  test(`no Indic digits on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const text = await page.locator("body").innerText();
    const found = text.match(/[٠-٩۰-۹]+/g) ?? [];
    expect(found, `أرقام هندية في ${path}`).toEqual([]);
  });

test("Arabic number formatting uses Latin digits", async ({ page }) => {
  await page.goto("/");
  const out = await page.evaluate(() => [
    new Intl.NumberFormat("ar-SA-u-nu-latn").format(38880),
    new Date(Date.UTC(2026, 10, 29)).toLocaleDateString(
      "ar-SA-u-ca-gregory-nu-latn",
      { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" },
    ),
  ]);
  expect(out[0]).toBe("38,880");
  expect(out[1]).toContain("29");
  expect(out[1]).toContain("2026");
});

test("any Indic digit shown later (members' own text) becomes Latin", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  // نص يضاف بعد التحميل (رسالة أو وصف منتج كتبه عضو بأرقام عربية).
  await page.evaluate(() => {
    const p = document.createElement("p");
    p.id = "digits-probe";
    p.textContent = "الغداء الساعة ١ و٠٥٥٥١٢٣٤٥٦ و۷";
    p.setAttribute("title", "٣ حبات");
    document.querySelector("main")!.append(p);
    const input = document.createElement("input");
    input.id = "digits-input";
    input.placeholder = "مثال ٢٥";
    input.value = "٤٨٢٦";
    document.querySelector("main")!.append(input);
  });
  const probe = page.locator("#digits-probe");
  await expect(probe).toHaveText("الغداء الساعة 1 و0555123456 و7");
  await expect(probe).toHaveAttribute("title", "3 حبات");
  await expect(page.locator("#digits-input")).toHaveAttribute(
    "placeholder",
    "مثال 25",
  );
  // ما يكتبه العضو في الحقل لا يُمس (يُحوَّل عند الحفظ كما كان).
  await expect(page.locator("#digits-input")).toHaveValue("٤٨٢٦");
  // تغيّر النص بعد ظهوره.
  await page.evaluate(() => {
    document.getElementById("digits-probe")!.firstChild!.nodeValue = "بعد ٩";
  });
  await expect(probe).toHaveText("بعد 9");
});
