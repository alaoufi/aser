import type { Locator, Page } from "@playwright/test";

/**
 * يختار تاريخًا في قوائم «يوم / شهر / سنة» (DateParts) بدل خانة التاريخ الأصلية،
 * التي كانت تقلب «يوم/شهر/سنة» في جوالات أندرويد (2026-12-13).
 */
export async function pickDate(
  scope: Page | Locator,
  label: string,
  iso: string,
) {
  const [y, m, d] = iso.split("-").map(Number);
  const group = scope.getByRole("group", { name: label, exact: true });
  await group.getByRole("combobox", { name: "اليوم" }).selectOption(String(d));
  await group.getByRole("combobox", { name: "الشهر" }).selectOption(String(m));
  await group.getByRole("combobox", { name: "السنة" }).selectOption(String(y));
}
