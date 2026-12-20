import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestRecipeCategory } from "../src/server/recipe-categorize";
import { categories } from "../src/server/constants";

/** اقتراح التصنيف من أقسام الموقع الافتراضية (طلب المالك 2026-12-20). */
const name = (title: string) => {
  const id = suggestRecipeCategory(title, categories);
  return id ? categories.find((c) => c.id === id)?.name : null;
};

test("recipe names map to the site's own categories", () => {
  assert.equal(name("كبسة لحم"), "الأرز والولائم");
  assert.equal(name("مندي دجاج"), "الأرز والولائم");
  assert.equal(name("مرقوق بالخضار"), "الجريش والقرصان والمرقوق");
  assert.equal(name("جريش أحمر"), "الجريش والقرصان والمرقوق");
  assert.equal(name("كنافة بالقشطة"), "الحلويات الشعبية");
  assert.equal(name("لقيمات"), "الحلويات الشعبية");
  assert.equal(name("فطائر السبانخ"), "المخبوزات والمعجنات");
  assert.equal(name("معكرونة بالسبانخ والكريمة"), "الأكلات الشعبية والتراثية");
  assert.equal(name("قهوة بالهيل"), "قهوة");
  assert.equal(name("شاهي بالنعناع"), "شاهي");
  assert.equal(name("عصير برتقال"), "مشروبات باردة");
  assert.equal(name("مخلل الليمون"), "المخللات والمربيات");
  assert.equal(name("دبس التمر"), "التمور ومشتقاتها");
});

test("no clear match leaves the recipe for manual classification", () => {
  assert.equal(name("وصفة سرية"), null);
  assert.equal(name(""), null);
});

test("works with renamed or custom categories", () => {
  const custom = [
    { id: "a", name: "أطباق الأرز", parentId: null },
    { id: "b", name: "حلا", parentId: null },
  ];
  assert.equal(suggestRecipeCategory("كبسة دجاج", custom), "a");
  assert.equal(suggestRecipeCategory("كيكة الزعفران", custom), "b");
  assert.equal(suggestRecipeCategory("قهوة", custom), null);
});

test(
  "admin auto-categorizes uncategorized recipes, sets one by hand, and members cannot",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { randomUUID } = await import("node:crypto");
    const { db } = await import("../src/server/db");
    const recipes = await import("../src/server/recipes");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const author = randomUUID();
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    const tag = randomUUID().slice(0, 6);
    const admin = {
      id: randomUUID(),
      name: "مشرف",
      role: "customer",
      permissions: ["recipes"],
    } as unknown as import("../src/lib/types").SessionUser;
    const member = {
      ...admin,
      permissions: [],
    } as unknown as import("../src/lib/types").SessionUser;
    try {
      await pool.query(
        "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'كاتبة',$2,'customer',now())",
        [
          author,
          "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
        ],
      );
      // «كبسة» تُعرف، و«وصفة» لا تُعرف، و«كنافة» لها تصنيف مسبق لا يُمس.
      await pool.query(
        `INSERT INTO jdatna.recipes(id,user_id,title,ingredients,method,author_name,status,category_id) VALUES
          ($1,$4,$5,'أرز ولحم','يطبخ','أم سالم','approved',NULL),
          ($2,$4,$6,'أشياء','يطبخ','أم سالم','pending',NULL),
          ($3,$4,$7,'سميد','يخبز','أم سالم','approved','1')`,
        [...ids, author, `كبسة ${tag}`, `وصفة ${tag}`, `كنافة ${tag}`],
      );
      await assert.rejects(
        recipes.adminAutoCategorize(member),
        /مراجعة الطبخات/,
      );
      const r = await recipes.adminAutoCategorize(admin);
      assert.deepEqual(
        r.done.filter((d) => d.title.endsWith(tag)),
        [{ title: `كبسة ${tag}`, category: "الأرز والولائم" }],
      );
      assert.ok(r.left.includes(`وصفة ${tag}`));
      const cat = async (id: string) =>
        (
          await pool.query(
            "SELECT category_id FROM jdatna.recipes WHERE id=$1",
            [id],
          )
        ).rows[0].category_id;
      assert.equal(await cat(ids[0]), "2");
      assert.equal(await cat(ids[1]), null);
      assert.equal(await cat(ids[2]), "1");
      // اليدوي: يضع التصنيف ويرفعه، ويرفض قسمًا مجهولًا.
      await recipes.adminSetRecipeCategory(admin, {
        id: ids[1],
        categoryId: "5",
      });
      assert.equal(await cat(ids[1]), "5");
      await recipes.adminSetRecipeCategory(admin, {
        id: ids[1],
        categoryId: "",
      });
      assert.equal(await cat(ids[1]), null);
      await assert.rejects(
        recipes.adminSetRecipeCategory(admin, { id: ids[1], categoryId: "zz" }),
        /اختر تصنيفًا من القائمة/,
      );
      // قائمة الإدارة تحمل الأقسام والاقتراح وعدد غير المصنّفة.
      const list = await recipes.adminRecipes(admin, "pending");
      const mine = list.recipes.find((x) => x.id === ids[1]);
      assert.equal(mine?.suggestedCategoryId, null);
      assert.ok(list.categories.some((c) => c.id === "2"));
      assert.ok(list.uncategorized >= 1);
      // الحالة لا تتغير بالتصنيف.
      assert.equal(
        (
          await pool.query("SELECT status FROM jdatna.recipes WHERE id=$1", [
            ids[0],
          ])
        ).rows[0].status,
        "approved",
      );
    } finally {
      await pool.query("DELETE FROM jdatna.recipes WHERE id=ANY($1)", [ids]);
      await pool.query("DELETE FROM jdatna.users WHERE id=$1", [author]);
    }
  },
);
