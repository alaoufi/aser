import { expect, test } from "@playwright/test";

/**
 * خريطة داخلية في حقل الموقع (2026-12-04): يضع العميل الدبوس بالضغط على الخريطة دون إذن الموقع،
 * فيُحفظ رابط خرائط بالإحداثيات للمندوب والأسرة، ويبدّل إلى صور القمر الصناعي.
 */
const user = {
  id: "map-user",
  name: "أسرة",
  phone: "+966500000001",
  role: "customer",
};
const city = {
  id: "c1",
  name: "الرياض",
  regionId: "riyadh",
  regionName: "منطقة الرياض",
};

test("the location field picks a pin on an internal map without location permission", async ({
  page,
}) => {
  // صور الخرائط لا تلزم الاختبار.
  await page.route(
    /^https:\/\/(tile\.openstreetmap\.org|server\.arcgisonline\.com)\//,
    (r) => r.abort(),
  );
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { user, registrationOpen: true } }),
  );
  await page.route("**/api/producer/status", (r) =>
    r.fulfill({ json: { state: null } }),
  );
  await page.route("**/api/producer/profile", (r) =>
    r.fulfill({ json: { profile: null, categories: [], cities: [city] } }),
  );
  await page.goto("/register");
  const field = page.getByLabel("عنوان أو رابط موقع العمل", { exact: true });
  const map = page.getByRole("application", { name: "خريطة تحديد الموقع" });
  await expect(map).toHaveAttribute("data-ready", "true");
  await map.click({ position: { x: 120, y: 120 } });
  await expect(field).toHaveValue(
    /^https:\/\/maps\.google\.com\/\?q=2\d\.\d{6},4\d\.\d{6}$/,
  );
  await expect(page.getByText("وُضع الدبوس ✓")).toBeVisible();
  // الإحداثيات المحفوظة تعيد الدبوس، وكتابة العنوان تبقى ممكنة.
  await page.getByRole("button", { name: "قمر صناعي" }).click();
  await expect(map).toHaveAttribute("data-base", "satellite");
  await page.getByRole("button", { name: "خريطة", exact: true }).click();
  await expect(map).toHaveAttribute("data-base", "street");
  await field.fill("حي الريان، شارع الأسرة");
  await expect(field).toHaveValue("حي الريان، شارع الأسرة");
});
