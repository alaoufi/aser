import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { SessionUser } from "../src/lib/types";

/**
 * طلب الاعتماد يُغلق بقرار أي مشرف (قرار المالك 2026-12-07): ينتقل من أجراس كل المشرفين إلى صندوقهم ويقل العدّاد،
 * ويظهر في صندوق الإدارة «معالَج» بمن اعتمد، ولا يتكرر الاعتماد.
 */
test(
  "approving a family or courier closes its request for every admin and cannot be repeated",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const m = await import("../src/server/management");
    const { reviewCourier } = await import("../src/server/couriers");
    const { myNotifications } = await import("../src/server/notifications");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const users: string[] = [];
    const mk = async (role: string, name = role) => {
      const u = {
        id: randomUUID(),
        name,
        phone:
          "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
        role,
      };
      users.push(u.id);
      await pool.query(
        "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,$2,$3,$4,now())",
        [u.id, u.name, u.phone, u.role],
      );
      return u as unknown as SessionUser;
    };
    const family = randomUUID(),
      courier = randomUUID();
    try {
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      const first = await mk("admin", "المشرف الأول");
      const second = await mk("admin", "المشرف الثاني");
      const owner = await mk("producer");
      const driver = await mk("courier");
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة تنتظر',$4,$5,'pending')",
        [family, owner.id, "pending-" + family, city, owner.phone],
      );
      await pool.query(
        "INSERT INTO jdatna.courier_profiles(id,user_id,name,city_id,car_type,status,national_id_encrypted) VALUES($1,$2,'مندوب ينتظر',$3,'سيارة','pending','test-only')",
        [courier, driver.id, city],
      );
      // الطلبان كما يصلان: إشعار لكل المشرفين وصف في صندوق الإدارة بوسم صاحبه.
      await m.notifyApprovers(
        "أسرة تنتظر",
        undefined,
        undefined,
        `/admin/producers?family=${family}`,
        m.familyApprovalTag(family),
      );
      await m.notifyApprovers(
        "مندوب ينتظر",
        "مندوب ينتظر",
        "مندوب جديد",
        "/admin/approvals",
        m.courierApprovalTag(courier),
      );
      // العدّاد غير المقروء يُحسب لطلبي هذا الاختبار فقط: اختبارات أخرى تعمل معه بالتوازي
      // ترسل طلبات موافقة لكل المشرفين فتزيد العدّاد العام (فشل متقطع في CI 2026-12-18).
      const bell = async (u: SessionUser) => {
        await myNotifications(u);
        const mine = [
          m.familyApprovalTag(family),
          m.courierApprovalTag(courier),
        ];
        return {
          unread: (
            await pool.query(
              "SELECT 1 FROM jdatna.notifications WHERE user_id=$1 AND read_at IS NULL AND handled_at IS NULL AND tag=ANY($2)",
              [u.id, mine],
            )
          ).rows.length,
          tags: (
            await pool.query(
              "SELECT tag FROM jdatna.notifications WHERE user_id=$1 AND handled_at IS NULL AND tag=ANY($2)",
              [
                u.id,
                [m.familyApprovalTag(family), m.courierApprovalTag(courier)],
              ],
            )
          ).rows.length,
        };
      };
      const before = await bell(second);
      assert.equal(before.tags, 2);

      // يعتمد المشرف الأول الأسرة: يُغلق الطلب عند الثاني أيضًا ويقل عدّاده.
      await m.reviewProducer(first, family, {
        decision: "approved",
        reason: "",
        eligibilityConfirmed: true,
      });
      const after = await bell(second);
      assert.equal(after.tags, 1);
      assert.equal(after.unread, before.unread - 1);
      const inbox = (
        await pool.query(
          "SELECT handled_at,handled_by,handled_note FROM jdatna.admin_inbox WHERE tag=$1",
          [m.familyApprovalTag(family)],
        )
      ).rows;
      assert.equal(inbox.length, 1);
      assert.ok(inbox[0].handled_at);
      assert.equal(inbox[0].handled_by, first.id);
      assert.equal(inbox[0].handled_note, "اعتُمد");
      // يبقى في صندوق إشعارات المشرف.
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM jdatna.notifications WHERE user_id=$1 AND tag=$2",
            [second.id, m.familyApprovalTag(family)],
          )
        ).rows[0].n,
        1,
      );

      // الثاني يحاول الاعتماد بعده: مرفوض بمن اعتمد.
      await assert.rejects(
        m.reviewProducer(second, family, {
          decision: "approved",
          reason: "",
          eligibilityConfirmed: true,
        }),
        (e: Error & { status?: number }) =>
          e.status === 409 &&
          e.message.startsWith("سبق اعتماد هذه الأسرة") &&
          e.message.includes("المشرف الأول"),
      );
      // «مكتمل الشروط» تغيير مشروع على أسرة معتمدة، ولا يتكرر بعدها.
      await m.reviewProducer(second, family, {
        decision: "complete",
        reason: "",
        eligibilityConfirmed: true,
      });
      await assert.rejects(
        m.reviewProducer(first, family, {
          decision: "complete",
          reason: "",
          eligibilityConfirmed: true,
        }),
        { status: 409 },
      );

      // المندوب كذلك.
      await reviewCourier(second, courier, { decision: "approved" });
      assert.equal((await bell(first)).tags, 0);
      await assert.rejects(
        reviewCourier(first, courier, { decision: "approved" }),
        (e: Error & { status?: number }) =>
          e.status === 409 && e.message.includes("المشرف الثاني"),
      );
      // إشعار العضو نفسه بالوسم لا يُغلق: المباركة تبقى في جرس المندوب.
      assert.equal(
        (
          await pool.query(
            "SELECT handled_at FROM jdatna.admin_inbox WHERE tag=$1",
            [m.courierApprovalTag(courier)],
          )
        ).rows[0].handled_at instanceof Date,
        true,
      );
    } finally {
      await pool.query("DELETE FROM jdatna.admin_inbox WHERE tag=ANY($1)", [
        [m.familyApprovalTag(family), m.courierApprovalTag(courier)],
      ]);
      await pool.query(
        "DELETE FROM jdatna.admin_inbox WHERE actor_id=ANY($1::uuid[]) OR party_id=ANY($1::uuid[])",
        [users],
      );
      await pool.query(
        "DELETE FROM jdatna.producer_verifications WHERE producer_id=$1",
        [family],
      );
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=ANY($1::uuid[])",
        [users],
      );
      await pool.query("DELETE FROM jdatna.courier_profiles WHERE id=$1", [
        courier,
      ]);
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        users,
      ]);
    }
  },
);
