import { test, expect } from "@playwright/test";

/**
 * لوحة الأسرة ← «المعجبون والمتابعون» (طلب المالك 2026-12-18): الأسماء والتواريخ والمنتج، وخيارات
 * إشعار التقييم والإعجاب والمتابعة تُحفظ، والقوائم تبقى بعد الإيقاف.
 */
test("a family sees who follows and likes it, and switches each notification off and on", async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("jdatna:family-welcome", "1"),
  );
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "f",
          name: "أم سالم",
          phone: "+966500000041",
          role: "producer",
          familyName: "أكلات نجدية",
        },
        registrationOpen: true,
      },
    }),
  );
  let mutes: string[] = [];
  const sent: unknown[] = [];
  const data = () => ({
    followers: [{ name: "سارة", at: "2026-12-17T10:00:00Z" }],
    likes: [
      { name: "نورة", at: "2026-12-18T09:00:00Z" },
      { name: "سارة", at: "2026-12-16T09:00:00Z" },
    ],
    productLikes: [
      {
        name: "خالد",
        at: "2026-12-18T08:00:00Z",
        productId: "11111111-1111-4111-8111-111111111111",
        product: "مرقوق",
      },
    ],
    mutes,
  });
  await page.route("**/api/producer/fans", async (r) => {
    if (r.request().method() === "PATCH") {
      const body = r.request().postDataJSON() as { kind: string; on: boolean };
      sent.push(body);
      mutes = body.on
        ? mutes.filter((k) => k !== body.kind)
        : [...mutes, body.kind];
    }
    await r.fulfill({ json: data() });
  });
  await page.goto("/dashboard/fans");
  await expect(
    page.getByRole("heading", { level: 1, name: "المعجبون والمتابعون" }),
  ).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "أقسام الأسرة المنتجة" });
  await expect(
    tabs.getByRole("link", { name: "المعجبون والمتابعون" }),
  ).toHaveAttribute("aria-current", "page");

  const followers = page.getByRole("region", { name: "المتابعون (1)" });
  await expect(followers.getByRole("listitem")).toHaveCount(1);
  await expect(followers).toContainText("سارة");
  await expect(followers).toContainText("17 ديسمبر 2026");
  const likes = page.getByRole("region", { name: "المعجبون بالأسرة (2)" });
  await expect(likes.getByRole("listitem").first()).toContainText("نورة");
  const products = page.getByRole("region", {
    name: "المعجبون بالمنتجات (1)",
  });
  await expect(
    products.getByRole("link", { name: "أعجبه «مرقوق»" }),
  ).toHaveAttribute("href", "/products/11111111-1111-4111-8111-111111111111");

  const like = page.getByRole("checkbox", { name: "إشعار الإعجاب" });
  await expect(
    page.getByRole("checkbox", { name: "إشعار التقييم" }),
  ).toBeChecked();
  await expect(like).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "إشعار المتابعة" }),
  ).toBeChecked();
  await like.uncheck();
  await expect(like).not.toBeChecked();
  await expect(like).toBeEnabled();
  // القوائم باقية بعد الإيقاف.
  await expect(likes.getByRole("listitem")).toHaveCount(2);
  await like.check();
  await expect(like).toBeChecked();
  expect(sent).toEqual([
    { kind: "like", on: false },
    { kind: "like", on: true },
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
