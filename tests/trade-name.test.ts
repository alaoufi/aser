import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { profileSchema } from "../src/server/validation";
import { db } from "../src/server/db";
import {
  saveProfile,
  ownProfile,
  saveProduct,
  tradeNameAvailable,
} from "../src/server/management";
import {
  getProducer,
  getProduct,
  searchProducers,
} from "../src/server/catalog";
const basic = {
  name: "الاسم الشخصي للاختبار",
  phone: "+966500000001",
  cityId: "riyadh",
  documentId: "00000000-0000-4000-8000-000000000001",
  documentType: "other_document",
  nationalId: "1234567890",
  workLocation: "موقع عمل خاص للاختبار",
};
test("the public (trade) name is trimmed, bounded and cannot be cleared", () => {
  assert.equal(
    profileSchema.parse({ ...basic, tradeName: "  مذاق جدتنا  " }).tradeName,
    "مذاق جدتنا",
  );
  assert.equal(
    profileSchema.safeParse({ ...basic, tradeName: "x".repeat(121) }).success,
    false,
  );
  assert.equal(
    profileSchema.safeParse({ ...basic, tradeName: "" }).success,
    false,
  );
});
test(
  "isolated public name: required at signup, shown publicly, unique across families, and the internal name stays private",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const uid = randomUUID(),
      doc = randomUUID();
    let pid: string | undefined;
    let productId: string | undefined;
    let otherId: string | undefined, otherPid: string | undefined;
    const user = {
      id: uid,
      name: "اسم المالك",
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role: "customer" as const,
    };
    try {
      await pool.query(
        "INSERT INTO jdatna.users(id,phone,name,phone_verified_at)VALUES($1,$2,$3,now())",
        [uid, user.phone, user.name],
      );
      await pool.query(
        "INSERT INTO jdatna.producer_documents(id,user_id,type,object_key,mime,size)VALUES($1,$2,'other_document',$3,'application/pdf',10)",
        [doc, uid, "test/" + doc],
      );
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      const data = {
        ...basic,
        phone: user.phone,
        cityId: city,
        documentId: doc,
        // «انتهاء الرخصة» إلزامي مع المستند (قرار المالك 2026-11-29).
        documentExpiresAt: "2030-01-01",
        name: "اسم-شخصي-" + uid,
        categoryIds: ["12"],
      };
      // التسجيل دون اسم معلن مرفوض.
      await assert.rejects(saveProfile(user, data), /الاسم التجاري المعلن/);
      pid = (await saveProfile(user, { ...data, tradeName: "تجاري-" + uid }))
        .id;
      assert.equal((await ownProfile(user)).tradeName, "تجاري-" + uid);
      await saveProfile(user, data);
      assert.equal((await ownProfile(user)).tradeName, "تجاري-" + uid);
      await pool.query(
        "UPDATE jdatna.producer_profiles SET status='approved'WHERE id=$1",
        [pid],
      );
      assert.equal((await getProducer("family-" + pid))?.name, "تجاري-" + uid);
      // قرار المالك 2026-11-24: التعديل العادي يبقي الأسرة المعتمدة ظاهرة،
      // وتغيير الاسم التجاري يعيدها «بانتظار الاعتماد».
      const statusOf = async () =>
        (
          await pool.query(
            "SELECT status FROM jdatna.producer_profiles WHERE id=$1",
            [pid],
          )
        ).rows[0].status;
      assert.equal(
        (await saveProfile(user, { ...data, description: "وصف جديد" })).status,
        "approved",
      );
      assert.equal(await statusOf(), "approved");
      assert.equal(
        (await saveProfile(user, { ...data, tradeName: "تجاري2-" + uid }))
          .status,
        "pending",
      );
      assert.equal(await statusOf(), "pending");
      await saveProfile(user, { ...data, tradeName: "تجاري-" + uid });
      await pool.query(
        "UPDATE jdatna.producer_profiles SET status='approved'WHERE id=$1",
        [pid],
      );
      // البحث بالاسم المعلن فقط؛ الاسم الداخلي (للإدارة) لا يكشف الأسرة.
      assert.ok(
        (await searchProducers({ q: "تجاري-" + uid })).some(
          (p) => p.id === pid,
        ),
      );
      assert.ok(
        !(await searchProducers({ q: data.name })).some((p) => p.id === pid),
      );
      productId = (
        await saveProduct(
          user,
          {
            name: "طبق اسم تجاري",
            description: "وصف منتج اختبار الاسم التجاري",
            price: 12,
            unit: "طبق",
            status: "available",
            categoryIds: ["12"],
          },
          false,
        )
      ).id;
      assert.equal((await getProduct(productId))?.producerName, "تجاري-" + uid);
      await assert.rejects(saveProfile(user, { ...data, tradeName: "" }));
      // أسرة أخرى لا تأخذ الاسم المعلن نفسه، ولو اختلفت الهمزة أو المسافات أو التاء المربوطة.
      const other = {
        id: randomUUID(),
        name: "مالك آخر",
        phone:
          "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
        role: "customer" as const,
      };
      await pool.query(
        "INSERT INTO jdatna.users(id,phone,name,phone_verified_at)VALUES($1,$2,$3,now())",
        [other.id, other.phone, other.name],
      );
      otherId = other.id;
      await saveProfile(user, { ...data, tradeName: "أكلة  جدة " + uid });
      await assert.rejects(
        saveProfile(other, {
          ...data,
          phone: other.phone,
          documentId: undefined,
          documentType: "producer_certificate",
          tradeName: "اكلة جده " + uid,
        }),
        { status: 409, message: "هذا الاسم مستخدم، اختر اسمًا آخر" },
      );
      // الفحص الفوري أثناء الكتابة يعطي الرسالة نفسها، واسم الأسرة نفسها متاح لها.
      assert.deepEqual(await tradeNameAvailable(other, "اكلة جده " + uid), {
        available: false,
        message: "هذا الاسم مستخدم، اختر اسمًا آخر",
      });
      assert.deepEqual(await tradeNameAvailable(user, "أكلة جدة " + uid), {
        available: true,
      });
      // والاسم الداخلي يتكرر بلا مانع.
      const second = await saveProfile(other, {
        ...data,
        phone: other.phone,
        documentId: undefined,
        documentType: "producer_certificate",
        tradeName: "أسرة مختلفة " + uid,
      });
      otherPid = second.id;
      // أسرة أوقفتها الإدارة لا تعيد نفسها «بانتظار الاعتماد» بتعديل ملفها.
      await pool.query(
        "UPDATE jdatna.producer_profiles SET status='suspended' WHERE id=$1",
        [otherPid],
      );
      await assert.rejects(
        saveProfile(other, {
          ...data,
          phone: other.phone,
          documentId: undefined,
          documentType: "producer_certificate",
          tradeName: "أسرة مختلفة " + uid,
        }),
        { status: 403 },
      );
      assert.equal(
        (
          await pool.query(
            "SELECT status FROM jdatna.producer_profiles WHERE id=$1",
            [otherPid],
          )
        ).rows[0].status,
        "suspended",
      );
    } finally {
      if (productId) {
        await pool.query(
          "DELETE FROM jdatna.product_categories WHERE product_id=$1",
          [productId],
        );
        await pool.query("DELETE FROM jdatna.products WHERE id=$1", [
          productId,
        ]);
      }
      if (pid) {
        await pool.query(
          "DELETE FROM jdatna.producer_verifications WHERE producer_id=$1",
          [pid],
        );
        await pool.query(
          "DELETE FROM jdatna.producer_categories WHERE producer_id=$1",
          [pid],
        );
        await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
          pid,
        ]);
      }
      if (otherPid) {
        for (const t of ["producer_verifications", "producer_categories"])
          await pool.query(`DELETE FROM jdatna.${t} WHERE producer_id=$1`, [
            otherPid,
          ]);
        await pool.query(
          "DELETE FROM jdatna.producer_private WHERE producer_id=$1",
          [otherPid],
        );
        await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
          otherPid,
        ]);
      }
      await pool.query(
        "DELETE FROM jdatna.producer_private WHERE producer_id=$1",
        [pid ?? null],
      );
      await pool.query("DELETE FROM jdatna.producer_documents WHERE id=$1", [
        doc,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        [uid, otherId ?? uid],
      ]);
      await pool.end();
    }
  },
);
