import { test, expect, type Page } from "@playwright/test";

/**
 * دعوة تثبيت التطبيق من المتصفح (طلب المالك 2026-12-18: «اهتم بنشر التطبيقات والموقع على المتصفحات»).
 * المتصفح الآلي يطلبها بعلامة، فتظهر فورًا بدل انتظار 25 ثانية.
 */
const now = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("jdatna:install-now", "1"));

test.describe("on iPhone Safari", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  test("the App Store invitation and Safari's smart app banner, and «later» hides it for two weeks", async ({
    page,
  }) => {
    await now(page);
    await page.goto("/about");
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      "content",
      /app-id=6833382132/,
    );
    const card = page.getByRole("complementary", {
      name: "ثبّت أكلات جدتنا على جهازك",
    });
    await expect(card).toBeVisible();
    await expect(
      card.getByRole("link", { name: "حمّل من App Store" }),
    ).toHaveAttribute("href", "https://apps.apple.com/sa/app/id6833382132");
    await card.getByRole("button", { name: "لاحقًا" }).click();
    await expect(card).toBeHidden();
    await page.goto("/guide");
    await expect(
      page.getByRole("complementary", { name: "ثبّت أكلات جدتنا على جهازك" }),
    ).toHaveCount(0);
    const until = await page.evaluate(() =>
      Number(localStorage.getItem("jdatna:install-later")),
    );
    expect(until - Date.now()).toBeGreaterThan(13 * 24 * 3600 * 1000);
  });
});

test.describe("on desktop Chrome", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  });
  test("Chrome offers to install the site itself, and the card is never shown inside the app", async ({
    page,
  }) => {
    await now(page);
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const announce = () =>
      page.evaluate(() => {
        const e = new Event("beforeinstallprompt") as Event & {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: string }>;
        };
        e.prompt = async () => {
          (window as unknown as { prompted: boolean }).prompted = true;
        };
        e.userChoice = Promise.resolve({ outcome: "accepted" });
        window.dispatchEvent(e);
      });
    const card = page.getByRole("complementary", {
      name: "ثبّت أكلات جدتنا على جهازك",
    });
    // كروم يعلن قابلية التثبيت (يُعاد حتى تكتمل الصفحة)؛ البطاقة تعرض «تثبيت» وتطلب نافذة المتصفح.
    await expect
      .poll(async () => {
        await announce();
        return card.isVisible();
      })
      .toBe(true);
    await card.getByRole("button", { name: "تثبيت" }).click();
    await expect(card).toBeHidden();
    expect(
      await page.evaluate(
        () => (window as unknown as { prompted?: boolean }).prompted,
      ),
    ).toBe(true);
    // داخل التطبيق (?source=app) لا تظهر.
    await page.goto("/about?source=app");
    await page.evaluate(() => {
      const e = new Event("beforeinstallprompt");
      window.dispatchEvent(e);
    });
    await page.waitForTimeout(300);
    await expect(
      page.getByRole("complementary", { name: "ثبّت أكلات جدتنا على جهازك" }),
    ).toHaveCount(0);
  });
});

test("the manifest names both store apps and keeps the site installable", async ({
  request,
}) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.display).toBe("standalone");
  expect(m.prefer_related_applications).toBe(false);
  expect(m.related_applications).toContainEqual({
    platform: "itunes",
    url: "https://apps.apple.com/sa/app/id6833382132",
  });
});
