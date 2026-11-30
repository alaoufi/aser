import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * «كلمات اللهجة» (2026-11-30): ما لم يفهمه «التفاهم» يُعدّ جذورًا فقط، والإدارة تربط الكلمة بأكلة
 * أو قسم أو تجعلها عامة أو تحظرها، و«التفاهم» يستعملها فورًا. لصاحب صلاحية القسم فقط.
 */
test(
  "dialect words are counted, given a meaning by the administration, and used by the understanding",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const d = await import("../src/server/dialect");
    const { understandFood } = await import("../src/lib/food-intent");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const tag = randomUUID().replace(/[\d-]/g, "").slice(0, 3);
    // كلمات عربية فريدة لهذا التشغيل.
    const odd = (s: string) =>
      s + [...tag].map((c) => "ابتثجحخ"[c.charCodeAt(0) % 7]).join("");
    const w1 = odd("مصابيب");
    const w2 = odd("لذيذ");
    const w3 = odd("شتيمه");
    const users: string[] = [];
    const user = async (role: string, permissions: string[] = []) => {
      const id = randomUUID();
      users.push(id);
      await pool.query(
        "INSERT INTO jdatna.users(id,phone,name,role,phone_verified_at,permissions) VALUES($1,$2,'عضو',$3,now(),$4)",
        [
          id,
          "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
          role,
          permissions,
        ],
      );
      return { id, role, permissions } as never;
    };
    const keys = [w1, w2, w3].map(d.dialectKey);
    try {
      const staff = await user("customer", ["dialect"]);
      const other = await user("customer", ["certificates"]);
      await assert.rejects(d.adminDialect(other), { status: 403 });
      await assert.rejects(
        d.setDialectWord(other, { word: w1, status: "ignored" }),
        { status: 403 },
      );
      // البحث يعدّ ما لم يُفهم.
      const ask = async (text: string) => {
        d.forgetDialectCache();
        const i = understandFood(text, { dialect: await d.dialectWords() });
        await d.learnUnknownWords(i.unknown);
        return i;
      };
      await ask(`أبي ${w1} ${w2} لعشرة`);
      await ask(`ابغى ${w1}`);
      const hits = async (w: string) =>
        (
          await pool.query(
            "SELECT hits,status FROM jdatna.dialect_words WHERE word=$1",
            [d.dialectKey(w)],
          )
        ).rows[0];
      assert.deepEqual(await hits(w1), { hits: 2, status: "learning" });
      assert.equal((await hits(w2)).hits, 1);
      const list = await d.adminDialect(staff);
      assert.ok(list.rows.some((r) => r.word === d.dialectKey(w1)));
      assert.ok(list.dishes.some((x) => x.id === "معصوب"));
      // المعنى يجب أن يكون أكلة أو قسمًا موجودًا.
      await assert.rejects(
        d.setDialectWord(staff, {
          word: w1,
          status: "approved",
          kind: "dish",
          target: "لا-توجد",
        }),
        { status: 400 },
      );
      await d.setDialectWord(staff, {
        word: w1,
        status: "approved",
        kind: "dish",
        target: "معصوب",
      });
      await d.setDialectWord(staff, { word: w2, status: "ignored" });
      // «التفاهم» يستعملها: الكلمة صارت معصوبًا، والعامة تُتجاهل.
      const i = await ask(`أبي ${w1} ${w2} لعشرة`);
      assert.deepEqual(
        i.dishes.map((x) => x.slug),
        ["معصوب"],
      );
      assert.equal(i.search, "معصوب");
      assert.deepEqual(i.unknown, []);
      assert.equal((await hits(w1)).hits, 2);
      // المحظورة لا تُعدّ.
      await d.setDialectWord(staff, { word: w3, status: "blocked" });
      await ask(`ابغى ${w3}`);
      assert.deepEqual(await hits(w3), { hits: 0, status: "blocked" });
      // يُسجَّل في «سجل النشاطات».
      const logged = (
        await pool.query(
          "SELECT count(*) AS n FROM jdatna.admin_audit_logs WHERE actor_id=$1 AND action='dialect.word'",
          [(staff as { id: string }).id],
        )
      ).rows[0].n;
      assert.equal(Number(logged), 3);
    } finally {
      await pool.query("DELETE FROM jdatna.dialect_words WHERE word=ANY($1)", [
        keys,
      ]);
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=ANY($1::uuid[])",
        [users],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        users,
      ]);
      d.forgetDialectCache();
    }
  },
);
