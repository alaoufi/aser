import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * حذف عضو موقوف من «الأعضاء والصلاحيات» (طلب المالك 2026-11-28): للمدير العام، والعضو موقوف أولًا،
 * ولا حساب إداري، وبكتابة «حذف نهائي». يحذف متعلقاته كحذف الحساب، ويختفي من القائمة.
 */
test(
  "the general manager deletes a suspended member with everything they own",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { adminDeleteMember } = await import("../src/server/account");
    const { listMembers } = await import("../src/server/members");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const ids: string[] = [];
    const mk = async (
      role: string,
      opts: { suspended?: boolean; permissions?: string[] } = {},
    ) => {
      const id = randomUUID();
      ids.push(id);
      await pool.query(
        "INSERT INTO jdatna.users(id,phone,name,role,phone_verified_at,suspended_at,permissions) VALUES($1,$2,$3,$4,now(),$5,$6)",
        [
          id,
          "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
          "حذفتجربة" + role,
          role,
          opts.suspended ? new Date() : null,
          opts.permissions ?? [],
        ],
      );
      return id;
    };
    const boss = await mk("admin");
    const me = { id: boss, role: "admin" } as never;
    const active = await mk("customer");
    const staff = await mk("customer", {
      suspended: true,
      permissions: ["orders"],
    });
    const owner = await mk("producer", { suspended: true });
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' ORDER BY id LIMIT 1",
      )
    ).rows[0].id;
    const family = randomUUID();
    const product = randomUUID();
    const confirm = "حذف نهائي";
    try {
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة للحذف',$4,'+966500000098','approved')",
        [family, owner, "del-" + family, city],
      );
      await pool.query(
        "INSERT INTO jdatna.products(id,producer_id,name,description,unit,status,visible) VALUES($1,$2,'طبق','وصف','صحن','available',true)",
        [product, family],
      );
      // غير المدير العام، وغير الموقوف، والحساب الإداري، والتأكيد الخطأ، وحسابك: مرفوض.
      await assert.rejects(
        adminDeleteMember(
          { id: staff, role: "customer", permissions: ["orders"] } as never,
          { id: owner, confirm },
        ),
        { status: 403 },
      );
      await assert.rejects(adminDeleteMember(me, { id: active, confirm }), {
        status: 409,
      });
      await assert.rejects(adminDeleteMember(me, { id: staff, confirm }), {
        status: 409,
      });
      await assert.rejects(
        adminDeleteMember(me, { id: owner, confirm: "نعم" }),
        {
          status: 400,
        },
      );
      await assert.rejects(adminDeleteMember(me, { id: boss, confirm }), {
        status: 400,
      });
      assert.deepEqual(await adminDeleteMember(me, { id: owner, confirm }), {
        deleted: true,
      });
      const user = (
        await pool.query(
          "SELECT deleted_at,phone FROM jdatna.users WHERE id=$1",
          [owner],
        )
      ).rows[0];
      assert.ok(user.deleted_at);
      assert.equal(user.phone, `deleted:${owner}`);
      assert.equal(
        (
          await pool.query("SELECT 1 FROM jdatna.products WHERE id=$1", [
            product,
          ])
        ).rowCount,
        0,
      );
      assert.equal(
        (
          await pool.query(
            "SELECT 1 FROM jdatna.producer_profiles WHERE id=$1",
            [family],
          )
        ).rowCount,
        0,
      );
      // يختفي من قائمة الأعضاء، ويُسجَّل في سجل الإدارة باسم من حذفه.
      const listed = (await listMembers(me, "حذفتجربة", "all")).map(
        (m) => m.id,
      );
      assert.equal(listed.includes(owner), false);
      assert.ok(listed.includes(active));
      const log = (
        await pool.query(
          "SELECT actor_id FROM jdatna.admin_audit_logs WHERE action='member.delete' AND target_id=$1",
          [owner],
        )
      ).rows[0];
      assert.equal(log?.actor_id, boss);
      // لا يُحذف مرتين.
      await assert.rejects(adminDeleteMember(me, { id: owner, confirm }), {
        status: 404,
      });
    } finally {
      await pool.query("DELETE FROM jdatna.products WHERE producer_id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        family,
      ]);
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=ANY($1::uuid[]) OR target_id=ANY($1::uuid[])",
        [ids],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        ids,
      ]);
    }
  },
);
