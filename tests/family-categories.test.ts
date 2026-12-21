import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/server/db";
import {
  saveProfile,
  saveProducerCategories,
  saveProduct,
  ownProfile,
  ownFulfillment,
} from "../src/server/management";
import { publicCategories } from "../src/server/catalog";
import {
  categoryFamilies,
  categoryProducts,
  deleteCategory,
  moveCategoryFamilies,
  moveCategoryProducts,
} from "../src/server/admin";
import type { SessionUser } from "../src/lib/types";

test(
  "isolated family categories: required at signup, editable without review, gate products and public visibility",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const uid = randomUUID(),
      doc = randomUUID(),
      tag = randomUUID().slice(0, 8);
    const catA = "fc-a-" + tag,
      catB = "fc-b-" + tag,
      catC = "fc-c-" + tag,
      catD = "fc-d-" + tag,
      catE = "fc-e-" + tag;
    let pid: string | undefined;
    let productId: string | undefined;
    const user = {
      id: uid,
      name: "أسرة أقسام",
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role: "customer" as const,
    };
    try {
      for (const id of [catA, catB, catC, catD, catE])
        await pool.query(
          "INSERT INTO jdatna.categories(id,name,slug,icon) VALUES($1,$1,$1,'✦')",
          [id],
        );
      await pool.query(
        "INSERT INTO jdatna.users(id,phone,name,phone_verified_at) VALUES($1,$2,$3,now())",
        [uid, user.phone, user.name],
      );
      await pool.query(
        "INSERT INTO jdatna.producer_documents(id,user_id,type,object_key,mime,size) VALUES($1,$2,'other_document',$3,'application/pdf',10)",
        [doc, uid, "test/" + doc],
      );
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      const data = {
        name: "أسرة أقسام " + tag,
        tradeName: "أقسام معلنة " + tag,
        phone: user.phone,
        cityId: city,
        documentId: doc,
        // «انتهاء الرخصة» إلزامي مع المستند (قرار المالك 2026-11-29).
        documentExpiresAt: "2030-01-01",
        documentType: "other_document",
        nationalId: "1234567890",
        workLocation: "موقع عمل خاص للاختبار",
      };
      // التسجيل يتطلب قسمًا واحدًا على الأقل.
      await assert.rejects(saveProfile(user, data), /قسمًا واحدًا/);
      pid = (await saveProfile(user, { ...data, categoryIds: [catA] })).id;
      // موقع التسجيل يصير موقع الأسرة في «التسليم» (بلاغ المالك 2026-12-21: «عند التسجيل ما يحفظ»).
      assert.equal(
        (await ownFulfillment(user)).pickupLocation,
        "موقع عمل خاص للاختبار",
      );
      assert.equal((await ownFulfillment(user)).fromRegistration, false);
      // أسرة سُجّلت قبل الإصلاح (موقعها في بيانات التسجيل فقط): يُقترح منها حتى تحفظه.
      await pool.query(
        "UPDATE jdatna.producer_profiles SET pickup_location=NULL WHERE id=$1",
        [pid],
      );
      assert.deepEqual(
        {
          pickupLocation: (await ownFulfillment(user)).pickupLocation,
          fromRegistration: (await ownFulfillment(user)).fromRegistration,
        },
        { pickupLocation: "موقع عمل خاص للاختبار", fromRegistration: true },
      );
      await pool.query(
        "UPDATE jdatna.producer_profiles SET status='approved' WHERE id=$1",
        [pid],
      );
      const visible = async (id: string) =>
        (await publicCategories()).some((c) => c.id === id);
      // قرار المالك 2026-12-20: القسم يظهر فور إضافته ولو فارغًا، بعدد 0.
      assert.equal(await visible(catA), true, "new empty category is public");
      assert.equal(
        (await publicCategories()).find((c) => c.id === catA)?.productCount,
        0,
      );

      // المنتج من أقسام الأسرة فقط.
      const product = {
        name: "منتج أقسام",
        description: "وصف منتج اختبار الأقسام",
        price: 10,
        unit: "طبق",
        status: "available",
      };
      await assert.rejects(
        saveProduct(user, { ...product, categoryIds: [catB] }, false),
        /من أقسامك فقط/,
      );
      productId = (
        await saveProduct(user, { ...product, categoryIds: [catA] }, false)
      ).id;
      const count = async (id: string) =>
        (await publicCategories()).find((c) => c.id === id)?.productCount;
      assert.equal(await visible(catA), true, "chosen and has product: shown");
      assert.equal(await count(catA), 1);
      assert.equal(await visible(catB), true, "nobody chose it: shown empty");
      assert.equal(await count(catB), 0);

      // تعديل الأقسام لاحقًا لا يعيد الملف للمراجعة، ولا يزيل قسمًا عليه منتجات.
      await saveProducerCategories(user, { categoryIds: [catA, catB] });
      assert.deepEqual((await ownProfile(user)).categoryIds.sort(), [
        catA,
        catB,
      ]);
      assert.equal(
        (
          await pool.query(
            "SELECT status FROM jdatna.producer_profiles WHERE id=$1",
            [pid],
          )
        ).rows[0].status,
        "approved",
      );
      assert.equal(await count(catB), 0, "chosen but no product: zero");
      await assert.rejects(
        saveProducerCategories(user, { categoryIds: [catB] }),
        { status: 409 },
      );
      await assert.rejects(
        saveProducerCategories(user, { categoryIds: ["missing-" + tag] }),
        { status: 400 },
      );
      // منتج مخفي لا يُظهر القسم.
      await pool.query("UPDATE jdatna.products SET visible=false WHERE id=$1", [
        productId,
      ]);
      assert.equal(await count(catA), 0, "hidden product is not counted");
      // إخفاء القسم من الإدارة وحده يُخفيه عن العامة.
      await pool.query("UPDATE jdatna.categories SET hidden=true WHERE id=$1", [
        catB,
      ]);
      assert.equal(await visible(catB), false, "hidden by admin: hidden");

      // نقل المنتجات من قسم لآخر (طلب المالك 2026-12-20) ليتحرر القسم فيُحذف.
      // المشرف: حساب موجود (سجل الإدارة يربط الفاعل بحسابه).
      const admin = {
        id: uid,
        name: "مشرف",
        role: "customer",
        permissions: ["categories"],
      } as unknown as SessionUser;
      const member = { ...admin, permissions: [] } as unknown as SessionUser;
      await assert.rejects(
        moveCategoryProducts(member, { from: catA, to: catC }),
        { status: 403 },
      );
      await assert.rejects(
        moveCategoryProducts(admin, { from: catA, to: catA }),
        /قسمًا آخر/,
      );
      assert.deepEqual(
        (await categoryProducts(admin, catA)).map((p) => p.id),
        [productId],
      );
      const moved = await moveCategoryProducts(admin, { from: catA, to: catC });
      assert.deepEqual(moved, {
        moved: 1,
        familiesAdded: 1,
        fromName: catA,
        toName: catC,
      });
      const cats = async (sql: string, id: string) =>
        (await pool.query(sql, [id])).rows.map((r) => r.category_id).sort();
      assert.deepEqual(
        await cats(
          "SELECT category_id FROM jdatna.product_categories WHERE product_id=$1",
          productId!,
        ),
        [catC],
      );
      // القسم الجديد أُضيف لأقسام الأسرة، وأقسامها القديمة باقية.
      assert.deepEqual(
        await cats(
          "SELECT category_id FROM jdatna.producer_categories WHERE producer_id=$1",
          pid!,
        ),
        [catA, catB, catC].sort(),
      );
      assert.deepEqual(await categoryProducts(admin, catA), []);
      await assert.rejects(
        moveCategoryProducts(admin, { from: catA, to: catC }),
        /لا توجد منتجات/,
      );
      // نقل منتج بعينه يعيده.
      await moveCategoryProducts(admin, {
        from: catC,
        to: catA,
        productIds: [productId!],
      });
      assert.deepEqual(
        await cats(
          "SELECT category_id FROM jdatna.product_categories WHERE product_id=$1",
          productId!,
        ),
        [catA],
      );
      // القسم الفارغ يُحذف بلا تأكيد على منتجات.
      // بقي عليه اختيار الأسرة فقط: الحذف يسمّيه ويطلب تأكيدًا (2026-12-21)، ثم يُزال من أقسامها.
      await assert.rejects(
        deleteCategory(admin, { id: catC }),
        /1 أسرة اختارته: يُزال من أقسامها/,
      );
      await deleteCategory(admin, { id: catC, deleteProducts: true });

      // صورة في مكتبة الأسرة على القسم: تنتقل مع الأسرة (كانت تمنع حذف القسم).
      const photo = randomUUID();
      await pool.query(
        "INSERT INTO jdatna.photo_library(id,producer_id,name,category_id,object_key,size) VALUES($1,$2,'صورة حلويات',$3,$4,10)",
        [photo, pid, catA, "test/" + photo],
      );
      // نقل الأسر (2026-12-21): اختيار الأسرة ينتقل، ومنتجاتها في القسم معها، فيتحرر القسم.
      assert.deepEqual(await categoryFamilies(admin, catA), [
        { id: pid, name: "أقسام معلنة " + tag, products: 1 },
      ]);
      await assert.rejects(
        moveCategoryFamilies(member, { from: catA, to: catD }),
        { status: 403 },
      );
      assert.deepEqual(
        await moveCategoryFamilies(admin, { from: catA, to: catD }),
        { moved: 1, products: 1, photos: 1, fromName: catA, toName: catD },
      );
      assert.deepEqual(
        await cats(
          "SELECT category_id FROM jdatna.producer_categories WHERE producer_id=$1",
          pid!,
        ),
        [catB, catD].sort(),
      );
      assert.deepEqual(
        await cats(
          "SELECT category_id FROM jdatna.product_categories WHERE product_id=$1",
          productId!,
        ),
        [catD],
      );
      assert.deepEqual(await categoryFamilies(admin, catA), []);
      await assert.rejects(
        moveCategoryFamilies(admin, { from: catA, to: catD }),
        /لا توجد أسر/,
      );
      assert.equal(
        (
          await pool.query(
            "SELECT category_id FROM jdatna.photo_library WHERE id=$1",
            [photo],
          )
        ).rows[0].category_id,
        catD,
      );
      // القسم بلا منتجات ولا أسر ولا ارتباطات يُحذف مباشرة.
      const removed = await deleteCategory(admin, { id: catA });
      assert.equal(removed.familyLinksRemoved, 0);

      // ارتباطات أخرى (صورة، كلمة لهجة): الحذف يسمّيها ويطلب تأكيدًا، ثم يفكّها بلا خطأ.
      await pool.query(
        "UPDATE jdatna.photo_library SET category_id=$2 WHERE id=$1",
        [photo, catE],
      );
      const word = "كلمة" + tag.replace(/[^a-f]/g, "").slice(0, 4);
      await pool.query(
        "INSERT INTO jdatna.dialect_words(word,status,target_kind,target) VALUES($1,'approved','category',$2)",
        [word, catE],
      );
      await assert.rejects(deleteCategory(admin, { id: catE }), (e: Error) => {
        assert.match(e.message, /ارتباطات «fc-e-/);
        assert.match(e.message, /1 صورة في مكتبة صور الأسر/);
        assert.match(e.message, /1 كلمة في «اللهجة»/);
        return true;
      });
      await deleteCategory(admin, { id: catE, deleteProducts: true });
      assert.equal(
        (
          await pool.query(
            "SELECT category_id FROM jdatna.photo_library WHERE id=$1",
            [photo],
          )
        ).rows[0].category_id,
        null,
      );
      assert.deepEqual(
        (
          await pool.query(
            "SELECT status,target FROM jdatna.dialect_words WHERE word=$1",
            [word],
          )
        ).rows[0],
        { status: "learning", target: null },
      );
      await pool.query("DELETE FROM jdatna.dialect_words WHERE word=$1", [
        word,
      ]);
      await pool.query("DELETE FROM jdatna.photo_library WHERE id=$1", [photo]);
      assert.equal(
        (
          await pool.query("SELECT 1 FROM jdatna.categories WHERE id=$1", [
            catC,
          ])
        ).rowCount,
        0,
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
      await pool.query("DELETE FROM jdatna.producer_documents WHERE id=$1", [
        doc,
      ]);
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=$1",
        [uid],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=$1", [uid]);
      await pool.query(
        "DELETE FROM jdatna.producer_categories WHERE category_id=ANY($1)",
        [[catC, catD]],
      );
      await pool.query(
        "DELETE FROM jdatna.photo_library WHERE producer_id=$1",
        [pid ?? null],
      );
      await pool.query("DELETE FROM jdatna.categories WHERE id=ANY($1)", [
        [catA, catB, catC, catD, catE],
      ]);
      await pool.end();
    }
  },
);
