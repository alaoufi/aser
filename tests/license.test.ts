import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * «مرخّصة» / «تحتاج تجديد» (قرار المالك 2026-11-29): من تاريخ انتهاء الرخصة على آخر مستند للأسرة.
 * الإدارة تكتبه أو تصححه، والمستند المرفوض أو الاستثناء أو بلا تاريخ: لا علامة.
 */
test(
  "a family shows licensed while its license is valid, needs renewal after it expires",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { getProducer } = await import("../src/server/catalog");
    const { setLicenseExpiry } = await import("../src/server/management");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const owner = randomUUID(),
      family = randomUUID(),
      doc = randomUUID(),
      staff = randomUUID(),
      boss = randomUUID();
    const slug = "lic-" + family;
    const phone = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' ORDER BY id LIMIT 1",
      )
    ).rows[0].id;
    const license = async () => (await getProducer(slug))?.license ?? null;
    try {
      for (const [id, role, perms] of [
        [owner, "producer", []],
        [staff, "customer", ["orders"]],
        [boss, "admin", []],
      ] as const)
        await pool.query(
          "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at,permissions) VALUES($1,'عضو',$2,$3,now(),$4)",
          [id, phone(), role, perms],
        );
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة الرخصة',$4,$5,'approved')",
        [family, owner, slug, city, phone()],
      );
      // بلا مستند: لا علامة، والإدارة لا تكتب تاريخًا لمستند غير موجود.
      assert.equal(await license(), null);
      const admin = { id: boss, role: "admin" } as never;
      await assert.rejects(
        setLicenseExpiry(admin, {
          producerId: family,
          expiresAt: "2030-01-01",
        }),
        { status: 404 },
      );
      await pool.query(
        "INSERT INTO jdatna.producer_documents(id,user_id,type,object_key,mime,size) VALUES($1,$2,'producer_certificate',$3,'image/jpeg',10)",
        [doc, owner, "test/" + doc],
      );
      await pool.query(
        "INSERT INTO jdatna.producer_verifications(id,producer_id,document_id,document_type,decision) VALUES($1,$2,$3,'producer_certificate','approved')",
        [randomUUID(), family, doc],
      );
      // مستند بلا تاريخ: لا علامة.
      assert.equal(await license(), null);
      // غير الإدارة ومن لا صلاحية له على الأسر: مرفوض.
      await assert.rejects(
        setLicenseExpiry(
          { id: staff, role: "customer", permissions: ["orders"] } as never,
          { producerId: family, expiresAt: "2030-01-01" },
        ),
        { status: 403 },
      );
      await setLicenseExpiry(admin, {
        producerId: family,
        expiresAt: "2099-12-31",
      });
      assert.equal(await license(), "valid");
      // اليوم نفسه بتوقيت الرياض ما زالت سارية.
      const today = (
        await pool.query(
          "SELECT ((now() AT TIME ZONE 'Asia/Riyadh')::date)::text AS d",
        )
      ).rows[0].d as string;
      await setLicenseExpiry(admin, { producerId: family, expiresAt: today });
      assert.equal(await license(), "valid");
      await setLicenseExpiry(admin, {
        producerId: family,
        expiresAt: "2020-01-01",
      });
      assert.equal(await license(), "expired");
      // المستند المرفوض لا يُحسب.
      await pool.query(
        "UPDATE jdatna.producer_verifications SET decision='rejected' WHERE producer_id=$1",
        [family],
      );
      assert.equal(await license(), null);
    } finally {
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE target_id=$1",
        [family],
      );
      await pool.query(
        "DELETE FROM jdatna.producer_verifications WHERE producer_id=$1",
        [family],
      );
      await pool.query("DELETE FROM jdatna.producer_documents WHERE id=$1", [
        doc,
      ]);
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        [owner, staff, boss],
      ]);
    }
  },
);
