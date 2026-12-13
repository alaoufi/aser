import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * قسم «شهادات التميز» (طلب المالك 2026-11-28): الشهادات الصادرة، والأسر في الطريق إليها بتقدّمها،
 * ومن استوفت الشرط ولم تصدر لها تصدر عند فتح القسم. لصاحب صلاحية القسم فقط.
 */
test(
  "the certificates section lists issued certificates and each family's progress",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { adminCertificates } = await import("../src/server/certificates");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const users: string[] = [];
    const families: string[] = [];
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
      return id;
    };
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' ORDER BY id LIMIT 1",
      )
    ).rows[0].id;
    const family = async (name: string) => {
      const owner = await user("producer");
      const id = randomUUID();
      families.push(id);
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,$4,$5,'+966500000099','approved')",
        [id, owner, "ca-" + id, name, city],
      );
      return id;
    };
    const rate = async (target: string, stars: number[]) => {
      for (const s of stars)
        await pool.query(
          "INSERT INTO jdatna.ratings(id,kind,target_id,rater_id,rater_role,stars,comment,order_id) VALUES($1,'family',$2,$3,'member',$4,'',$5)",
          [randomUUID(), target, await user("customer"), s, randomUUID()],
        );
    };
    try {
      const ready = await family("أسرة استوفت");
      const near = await family("أسرة قريبة");
      const blocked = await family("أسرة فيها أقل");
      await rate(ready, Array(10).fill(5));
      await rate(near, Array(7).fill(5));
      await rate(blocked, [5, 5, 5, 4]);
      const staff = {
        id: await user("customer", ["certificates"]),
        role: "customer",
        permissions: ["certificates"],
      } as never;
      const other = {
        id: await user("customer", ["orders"]),
        role: "customer",
        permissions: ["orders"],
      } as never;
      await assert.rejects(adminCertificates(other), { status: 403 });
      const data = await adminCertificates(staff);
      assert.equal(data.needed, 10);
      // من استوفت الشرط تصدر لها عند فتح القسم.
      const issued = data.issued.find((c) => c.familyName === "أسرة استوفت");
      assert.ok(issued, "صدرت شهادة الأسرة التي استوفت");
      assert.equal(issued.ratingsCount, 10);
      const mine = data.progress.filter((p) => families.includes(p.id));
      assert.deepEqual(
        mine.map((p) => [p.name, p.fiveStar, p.below]),
        [
          ["أسرة قريبة", 7, 0],
          ["أسرة فيها أقل", 3, 1],
        ],
      );
      // فتح القسم مرة ثانية لا يكرر الشهادة.
      const again = await adminCertificates(staff);
      assert.equal(
        again.issued.filter((c) => c.familyName === "أسرة استوفت").length,
        1,
      );
    } finally {
      await pool.query(
        "DELETE FROM jdatna.certificates WHERE producer_id=ANY($1::uuid[])",
        [families],
      );
      await pool.query(
        "DELETE FROM jdatna.ratings WHERE target_id=ANY($1::uuid[])",
        [families],
      );
      await pool.query(
        "DELETE FROM jdatna.producer_profiles WHERE id=ANY($1::uuid[])",
        [families],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        users,
      ]);
    }
  },
);
