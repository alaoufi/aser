import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sortCategoryTree } from "../src/lib/category-label";
import type { Category, SessionUser } from "../src/lib/types";

// ترتيب الأقسام بالأسهم (طلب المالك 2026-12-21).
test("sortCategoryTree: admin order first, then the old order; unordered after ordered", () => {
  const c = (id: string, sortOrder?: number | null, parentId?: string) =>
    ({ id, name: id, slug: id, icon: "", sortOrder, parentId }) as Category;
  const ids = sortCategoryTree([
    c("1"),
    c("2", 2),
    c("3", 1),
    c("4"),
    c("31", 2, "3"),
    c("32", 1, "3"),
  ]).map((x) => x.id);
  assert.deepEqual(ids, ["3", "32", "31", "2", "1", "4"]);
});

test(
  "moveCategoryOrder swaps among siblings only and the order shows everywhere",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { moveCategoryOrder } = await import("../src/server/admin");
    const { getCategories } = await import("../src/server/catalog");
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const tag = randomUUID().slice(0, 8);
    const parent = "co-p-" + tag;
    const kids = ["a", "b", "c"].map((k) => `co-${k}-${tag}`);
    const uid = randomUUID();
    const admin = {
      id: uid,
      name: "مشرف",
      role: "customer",
      permissions: ["categories"],
    } as unknown as SessionUser;
    try {
      await pool.query(
        "INSERT INTO jdatna.users(id,phone,name,phone_verified_at) VALUES($1,$2,'مشرف',now())",
        [
          uid,
          "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
        ],
      );
      await pool.query(
        "INSERT INTO jdatna.categories(id,name,slug,icon) VALUES($1,$1,$1,'✦')",
        [parent],
      );
      for (const id of kids)
        await pool.query(
          "INSERT INTO jdatna.categories(id,name,slug,icon,parent_id) VALUES($1,$1,$1,'✦',$2)",
          [id, parent],
        );
      const order = async () =>
        (await getCategories(true))
          .filter((c) => c.parentId === parent)
          .map((c) => c.id);
      assert.deepEqual(await order(), kids);
      await assert.rejects(
        moveCategoryOrder({ ...admin, permissions: [] } as SessionUser, {
          id: kids[2],
          direction: "up",
        }),
      );
      const r = await moveCategoryOrder(admin, {
        id: kids[2],
        direction: "up",
      });
      assert.deepEqual(r, {
        ok: true,
        moved: true,
        name: kids[2],
        position: 2,
      });
      assert.deepEqual(await order(), [kids[0], kids[2], kids[1]]);
      await moveCategoryOrder(admin, { id: kids[2], direction: "up" });
      assert.deepEqual(await order(), [kids[2], kids[0], kids[1]]);
      // عند الطرف لا شيء يتغير.
      assert.equal(
        (await moveCategoryOrder(admin, { id: kids[2], direction: "up" }))
          .moved,
        false,
      );
      await moveCategoryOrder(admin, { id: kids[0], direction: "down" });
      assert.deepEqual(await order(), [kids[2], kids[1], kids[0]]);
      // المستوى الأعلى لم يُلمس.
      assert.equal(
        (
          await pool.query(
            "SELECT sort_order FROM jdatna.categories WHERE id=$1",
            [parent],
          )
        ).rows[0].sort_order,
        null,
      );
    } finally {
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=$1",
        [uid],
      );
      await pool.query("DELETE FROM jdatna.categories WHERE id=ANY($1)", [
        kids,
      ]);
      await pool.query("DELETE FROM jdatna.categories WHERE id=$1", [parent]);
      await pool.query("DELETE FROM jdatna.users WHERE id=$1", [uid]);
    }
  },
);
