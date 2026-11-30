import { expect, test, type Page } from "@playwright/test";

/**
 * «كلمات اللهجة» في لوحة الإدارة (2026-11-30): الكلمات التي لم يفهمها «التفاهم» الأكثر تكرارًا
 * أولًا، ولكل كلمة «تعني…» أكلة أو قسمًا أو كلمة عامة أو محظورة، وإضافة كلمة يدويًا. ردود محاكاة.
 */
async function asOwner(page: Page) {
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
}

const rows = [
  { word: "مصابيب", status: "learning", kind: null, target: null, hits: 14 },
  { word: "مفطح", status: "learning", kind: null, target: null, hits: 6 },
  { word: "طازج", status: "learning", kind: null, target: null, hits: 3 },
  {
    word: "حلا",
    status: "approved",
    kind: "category",
    target: "sweets",
    hits: 9,
  },
  { word: "ذيذ", status: "ignored", kind: null, target: null, hits: 4 },
].map((r) => ({ ...r, lastSeenAt: null }));

test("dialect words: unknown words first, give a word its meaning, add one by hand", async ({
  page,
}, info) => {
  await asOwner(page);
  const saved: unknown[] = [];
  await page.route("**/api/admin/dialect", (r) => {
    if (r.request().method() === "PUT") {
      const body = r.request().postDataJSON();
      saved.push(body);
      return r.fulfill({
        json: {
          word: body.word,
          status: body.status,
          kind: body.kind ?? null,
          target: body.target ?? null,
          hits: rows.find((x) => x.word === body.word)?.hits ?? 0,
          lastSeenAt: null,
        },
      });
    }
    return r.fulfill({
      json: {
        rows,
        dishes: [
          { id: "معصوب", name: "معصوب" },
          { id: "كبسة", name: "كبسة" },
        ],
        categories: [{ id: "sweets", name: "الحلويات" }],
      },
    });
  });
  await page.goto("/admin/dialect");
  const list = page.getByRole("list", { name: "الكلمات" });
  // يبدأ بما لم يفهمه الموقع، الأكثر تكرارًا أولًا.
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await expect(list.getByRole("listitem").first()).toContainText("مصابيب");
  await expect(list.getByRole("listitem").first()).toContainText(
    "بُحث بها 14 مرة",
  );
  await page.screenshot({
    path: `test-results/dialect-admin-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByLabel("معنى «مصابيب»").selectOption({ label: "معصوب" });
  await expect(page.getByRole("status")).toContainText("حُفظت «مصابيب»");
  expect(saved.at(-1)).toEqual({
    word: "مصابيب",
    status: "approved",
    kind: "dish",
    target: "معصوب",
  });
  await page.getByRole("button", { name: /^مفهومة/ }).click();
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list).toContainText("تعني: معصوب");
  await expect(list).toContainText("تعني: الحلويات");
  // إضافة كلمة يدويًا.
  await page.getByLabel("أضف كلمة").fill("قرصان الجنوب");
  await page.getByLabel("معنى الكلمة الجديدة").selectOption("ignored");
  await page.getByRole("button", { name: "إضافة" }).click();
  await expect
    .poll(() => saved.at(-1))
    .toEqual({
      word: "قرصان الجنوب",
      status: "ignored",
    });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
