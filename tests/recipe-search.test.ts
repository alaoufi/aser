import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// بلاغ المالك 2026-12-23: بحث «مرقوق» أظهر «الجريش» لأن تصنيفه «الجريش والقرصان والمرقوق».
test(
  "recipe search matches the name and ingredients only, names first",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { publicRecipes } = await import("../src/server/recipes");
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const tag = randomUUID().slice(0, 6);
    const user = randomUUID();
    const cat = `rs${tag}`;
    const [byCat, byName, byIngredient] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    const word = `مرقوق${tag}`;
    try {
      await pool.query(
        "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'عضو',$2,'customer',now())",
        [
          user,
          "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
        ],
      );
      await pool.query(
        "INSERT INTO jdatna.categories(id,name,slug,icon) VALUES($1,$2,$1,'✦')",
        [cat, `الجريش والقرصان و${word}`],
      );
      // الأقدم أولًا في «الأحدث»: المطابق بالمكونات أحدث، ومع ذلك يأتي بعد المطابق بالاسم.
      await pool.query(
        `INSERT INTO jdatna.recipes(id,user_id,title,ingredients,method,author_name,status,reviewed_at,category_id) VALUES
          ($1,$4,'جريش ${tag}','جريش ولبن','يطبخ','أم سالم','approved',now()-interval '1 hour',$5),
          ($2,$4,'${word} بالدجاج','طحين وماء','يطبخ','أم سالم','approved',now()-interval '2 hours',$5),
          ($3,$4,'قرصان ${tag}','خبز ${word} وخضار','يطبخ','أم سالم','approved',now(),$5)`,
        [byCat, byName, byIngredient, user, cat],
      );
      const ids = (await publicRecipes(word)).map((r) => r.id);
      assert.deepEqual(ids, [byName, byIngredient]);
      // بلا كلمة: الثلاث بالترتيب المختار.
      const all = (await publicRecipes("", "new", cat)).map((r) => r.id);
      assert.deepEqual(all, [byIngredient, byCat, byName]);
    } finally {
      await pool.query("DELETE FROM jdatna.recipes WHERE id=ANY($1)", [
        [byCat, byName, byIngredient],
      ]);
      await pool.query("DELETE FROM jdatna.categories WHERE id=$1", [cat]);
      await pool.query("DELETE FROM jdatna.users WHERE id=$1", [user]);
    }
  },
);
