import { test, expect } from "@playwright/test";
test("region precedes city, restricts cities and resets stale selection in all searches", async ({
  page,
}) => {
  // الرئيسية صار فيها حقل «وش تطلب اليوم» فقط بطلب المالك؛ المنطقة والمدينة في البحث وصفحة الأسر.
  for (const route of ["/browse", "/producers"]) {
    await page.goto(route);
    // في «طبخات اليوم» الفلاتر داخل زر «بحث» المطوي.
    if (route === "/browse")
      await page.locator("details.browse-search > summary").click();
    const region = page.locator('select[name="region"]');
    const city = page.locator('select[name="city"]');
    await expect(region).toBeVisible();
    expect(
      (
        await region
          .locator("option")
          .evaluateAll((options) =>
            options.map((o) => (o as HTMLOptionElement).value),
          )
      ).slice(1, 5),
    ).toEqual(["riyadh", "makkah", "madinah", "qassim"]);
    await region.selectOption("qassim");
    const qassimCities = await city.locator("option").allTextContents();
    for (const name of ["بريدة", "عنيزة", "الرس", "البكيرية", "البدائع"])
      expect(qassimCities).toContain(name);
    await region.selectOption("");
    await expect(city).toBeDisabled();
    await region.selectOption("makkah");
    await expect(city).toBeEnabled();
    await expect(city.locator('option[value="jeddah"]')).toHaveCount(1);
    await expect(city.locator('option[value="riyadh"]')).toHaveCount(0);
    await city.selectOption("jeddah");
    await region.selectOption("riyadh");
    await expect(city).toHaveValue("");
    await city.selectOption("riyadh");
    // بلا زر بحث (2026-12-23): الاختيار يُطبَّق فورًا، ولوحة «تصفح» تبقى مفتوحة ما دام فيها فلتر.
    await expect(
      region.locator("xpath=ancestor::form").getByRole("button"),
    ).toHaveCount(0);
    await expect(page).toHaveURL(/region=riyadh/);
    await expect(page).toHaveURL(/city=riyadh/);
    await expect(page.locator('select[name="region"]')).toHaveValue("riyadh");
    await expect(page.locator('select[name="city"]')).toHaveValue("riyadh");
  }
});
