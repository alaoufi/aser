import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { SessionUser } from "../src/lib/types";

/**
 * حذف الطلب التجريبي لمراجعة المتجر (طلب المالك 2026-12-18): المدير العام وحده، وطلبات أسرة
 * «مراجعة المتجر» فقط؛ يُحذف الطلب وتقييمه وإشعاره ومحادثته، ويبقى طلب الأسرة الحقيقية وحسابا المراجعة.
 */
test(
  "the general manager deletes a store-review trial order with its traces, and nothing else",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { deleteTrialOrder, adminOrders } =
      await import("../src/server/admin");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const ph = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const [admin, sub, reviewer, reviewFamilyUser, buyer, realFamilyUser] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    const [reviewFamily, realFamily] = [randomUUID(), randomUUID()];
    const [reviewProduct, realProduct] = [randomUUID(), randomUUID()];
    const [trialOrder, realOrder] = [randomUUID(), randomUUID()];
    const [trialChat, realChat] = [randomUUID(), randomUUID()];
    const users = [
      admin,
      sub,
      reviewer,
      reviewFamilyUser,
      buyer,
      realFamilyUser,
    ];
    // الحساب «مدير» في الذاكرة فقط؛ في القاعدة عضو عادي، حتى لا يغيّر عدد المدراء لاختبار «آخر مدير» المتزامن.
    try {
      await pool.query(
        `INSERT INTO jdatna.users(id,name,phone,role,permissions,phone_verified_at,review_account) VALUES
         ($1,'مدير',$7,'customer','{}',now(),false),($2,'مشرف',$8,'customer','{orders}',now(),false),
         ($3,'مراجع',$9,'customer','{}',now(),true),($4,'أسرة مراجعة',$10,'producer','{}',now(),true),
         ($5,'عميل',$11,'customer','{}',now(),false),($6,'أسرة',$12,'producer','{}',now(),false)`,
        [...users, ph(), ph(), ph(), ph(), ph(), ph()],
      );
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      await pool.query(
        `INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status,review_only) VALUES
         ($1,$2,$3,'أسرة المراجعة',$7,$8,'approved',true),($4,$5,$6,'أسرة حقيقية',$7,$9,'approved',false)`,
        [
          reviewFamily,
          reviewFamilyUser,
          "trial-" + reviewFamily.slice(0, 8),
          realFamily,
          realFamilyUser,
          "real-" + realFamily.slice(0, 8),
          city,
          ph(),
          ph(),
        ],
      );
      await pool.query(
        `INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES
         ($1,$2,'جريش بالدجاج (تجريبي)','و',45,'صحن','available'),($3,$4,'كبسة','و',45,'صحن','available')`,
        [reviewProduct, reviewFamily, realProduct, realFamily],
      );
      const order = (
        id: string,
        user: string,
        family: string,
        product: string,
      ) =>
        pool.query(
          `INSERT INTO jdatna.order_requests(id,request_key,request_hash,user_id,producer_id,product_id,snapshot,customer_name,phone,quantity,meal,start_date,end_date,notes,status)
           VALUES($1,$2,'h',$3,$4,$5,'{"productName":"x"}','عميل','+966500000000',1,'lunch',current_date,current_date,'','accepted')`,
          [id, randomUUID(), user, family, product],
        );
      await order(trialOrder, reviewer, reviewFamily, reviewProduct);
      await order(realOrder, buyer, realFamily, realProduct);
      await pool.query(
        "INSERT INTO jdatna.conversations(id,customer_id,producer_id) VALUES($1,$2,$3),($4,$5,$6)",
        [trialChat, reviewer, reviewFamily, realChat, buyer, realFamily],
      );
      await pool.query(
        "INSERT INTO jdatna.messages(id,conversation_id,sender_id,body) VALUES($1,$2,$3,'تجربة'),($4,$5,$6,'حقيقي')",
        [randomUUID(), trialChat, reviewer, randomUUID(), realChat, buyer],
      );
      await pool.query(
        "INSERT INTO jdatna.ratings(id,kind,target_id,rater_id,rater_role,stars,comment,order_id) VALUES($1,'family',$2,$3,'member',5,'',$4)",
        [randomUUID(), reviewFamily, reviewer, trialOrder],
      );
      await pool.query(
        "INSERT INTO jdatna.notifications(id,user_id,title,body,url,tag) VALUES($1,$2,'طلب جديد','','/dashboard/orders',$3)",
        [randomUUID(), reviewFamilyUser, "order-" + trialOrder],
      );
      const who = (id: string, role: string, permissions: string[] = []) =>
        ({ id, role, permissions }) as unknown as SessionUser;

      // المشرف بصلاحية الطلبات يرى العلامة ولا يحذف؛ ولا يُحذف طلب أسرة حقيقية.
      const listed = await adminOrders(who(sub, "customer", ["orders"]));
      assert.equal(
        listed.find((o: { id: string }) => o.id === trialOrder)?.trial,
        true,
      );
      assert.equal(
        listed.find((o: { id: string }) => o.id === realOrder)?.trial,
        false,
      );
      await assert.rejects(
        deleteTrialOrder(who(sub, "customer", ["orders"]), { id: trialOrder }),
        { status: 403 },
      );
      await assert.rejects(
        deleteTrialOrder(who(admin, "admin"), { id: realOrder }),
        { status: 404 },
      );
      assert.deepEqual(
        await deleteTrialOrder(who(admin, "admin"), { id: trialOrder }),
        { ok: true },
      );
      const count = async (sql: string, args: unknown[]) =>
        (await pool.query(sql, args)).rowCount;
      assert.equal(
        await count("SELECT 1 FROM jdatna.order_requests WHERE id=$1", [
          trialOrder,
        ]),
        0,
      );
      assert.equal(
        await count("SELECT 1 FROM jdatna.conversations WHERE id=$1", [
          trialChat,
        ]),
        0,
      );
      assert.equal(
        await count("SELECT 1 FROM jdatna.ratings WHERE order_id=$1", [
          trialOrder,
        ]),
        0,
      );
      assert.equal(
        await count("SELECT 1 FROM jdatna.notifications WHERE tag=$1", [
          "order-" + trialOrder,
        ]),
        0,
      );
      // الحقيقي باقٍ، وحسابا المراجعة وطبقها باقية، والحذف مسجَّل.
      assert.equal(
        await count("SELECT 1 FROM jdatna.order_requests WHERE id=$1", [
          realOrder,
        ]),
        1,
      );
      assert.equal(
        await count("SELECT 1 FROM jdatna.messages WHERE conversation_id=$1", [
          realChat,
        ]),
        1,
      );
      assert.equal(
        await count("SELECT 1 FROM jdatna.users WHERE id=ANY($1)", [
          [reviewer, reviewFamilyUser],
        ]),
        2,
      );
      assert.equal(
        await count("SELECT 1 FROM jdatna.products WHERE id=$1", [
          reviewProduct,
        ]),
        1,
      );
      assert.equal(
        await count(
          "SELECT 1 FROM jdatna.admin_audit_logs WHERE action='order.trial-delete' AND target_id=$1",
          [trialOrder],
        ),
        1,
      );
    } finally {
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE target_id=$1",
        [trialOrder],
      );
      await pool.query("DELETE FROM jdatna.ratings WHERE target_id=ANY($1)", [
        [reviewFamily, realFamily],
      ]);
      await pool.query(
        "DELETE FROM jdatna.notifications WHERE user_id=ANY($1)",
        [users],
      );
      await pool.query(
        "DELETE FROM jdatna.messages WHERE conversation_id=ANY($1)",
        [[trialChat, realChat]],
      );
      await pool.query("DELETE FROM jdatna.conversations WHERE id=ANY($1)", [
        [trialChat, realChat],
      ]);
      await pool.query(
        "DELETE FROM jdatna.order_requests WHERE producer_id=ANY($1)",
        [[reviewFamily, realFamily]],
      );
      await pool.query("DELETE FROM jdatna.products WHERE id=ANY($1)", [
        [reviewProduct, realProduct],
      ]);
      await pool.query(
        "DELETE FROM jdatna.producer_profiles WHERE id=ANY($1)",
        [[reviewFamily, realFamily]],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [users]);
    }
  },
);
