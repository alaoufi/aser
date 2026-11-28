import { expect, test } from "@playwright/test";

// «شهادات التميز» (طلب المالك 2026-11-28): الصادرة، والأسر في الطريق إليها، ونموذج الشهادة بالاسم والتوقيع.
test("admin follows excellence certificates and previews the certificate with a name", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: { id: "a", name: "مدير", phone: "+966500000009", role: "admin" },
        registrationOpen: true,
      },
    }),
  );
  await page.route("**/api/admin/summary", (r) =>
    r.fulfill({ json: { summary: {} } }),
  );
  await page.route("**/api/admin/producers", (r) =>
    r.fulfill({ json: { producers: [] } }),
  );
  await page.route("**/api/admin/certificates", (r) =>
    r.fulfill({
      json: {
        needed: 10,
        issued: [
          {
            id: "00000000-0000-4000-8000-0000000000c1",
            familyName: "مطبخ أم محمد",
            currentName: "مطبخ أم محمد",
            ratingsCount: 10,
            issuedAt: "2026-11-20T10:00:00Z",
            status: "approved",
            slug: "umm",
          },
        ],
        progress: [
          {
            id: "p1",
            name: "أكلات نجدية",
            slug: "najd",
            raters: 7,
            fiveStar: 7,
            below: 0,
          },
          {
            id: "p2",
            name: "حلويات بيتنا",
            slug: "sweet",
            raters: 4,
            fiveStar: 3,
            below: 1,
          },
        ],
      },
    }),
  );
  await page.goto("/admin/certificates");
  const issued = page.getByRole("region", { name: "الشهادات الصادرة" });
  await expect(issued).toContainText("مطبخ أم محمد");
  await expect(
    issued.getByRole("link", { name: "عرض الشهادة" }),
  ).toHaveAttribute(
    "href",
    "/certificates/00000000-0000-4000-8000-0000000000c1",
  );
  const progress = page.getByRole("region", { name: "في الطريق إلى الشهادة" });
  await expect(progress.getByRole("row").nth(1)).toContainText("7/10");
  await expect(progress.getByRole("row").nth(1)).toContainText("بقي 3");
  await expect(progress.getByRole("row").nth(2)).toContainText(
    "لا تنطبق: 1 قيّموا بأقل من خمس نجوم",
  );
  // نموذج الشهادة: الاسم المكتوب يظهر فيها، وعليها التوقيع.
  const sample = page.getByRole("region", { name: "نموذج الشهادة" });
  await expect(sample.getByRole("article")).toContainText("اسم الأسرة المنتجة");
  await sample.getByLabel("اسم للمعاينة").fill("مطبخ جدتي");
  await expect(sample.getByRole("article")).toContainText("مطبخ جدتي");
  await expect(
    sample.locator('img[src="/certificates/signature.png"]'),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
