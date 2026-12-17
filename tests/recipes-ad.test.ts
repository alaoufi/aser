import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { RecipesAd } from "../src/components/public/recipes-ad";

/** المكتبة الفارغة لا تُعرض للتصفح (طلب المالك 2026-12-18): الإعلان يدعو لإضافة أول طبخة. */
test("an empty library invites adding a recipe, not browsing", () => {
  const empty = renderToStaticMarkup(
    createElement(RecipesAd, {
      title: "مكتبة أكلات جدتنا",
      titles: [],
      count: 0,
    }),
  );
  assert.match(empty, /href="\/recipes\/new"/);
  assert.doesNotMatch(empty, /href="\/recipes"/);
  assert.match(empty, /أضف أول طبخة/);
  assert.doesNotMatch(empty, /تصفّح المكتبة/);
  const full = renderToStaticMarkup(
    createElement(RecipesAd, {
      title: "مكتبة أكلات جدتنا",
      titles: ["جريش"],
      count: 1,
    }),
  );
  assert.match(full, /href="\/recipes"/);
  assert.match(full, /تصفّح المكتبة/);
  assert.match(full, /href="\/recipes\/new"/);
  assert.match(full, /جريش/);
});
