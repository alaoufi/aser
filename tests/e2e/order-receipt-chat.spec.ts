import { expect, test } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * تأكيد الاستلام والتقييم (طلب المالك 2026-11-30): بعد اتفاق الطلب يظهر في بطاقة الطلب بالمحادثة
 * زر واضح «تأكيد الاستلام والتقييم» يفتح «هل استلمت طلبك؟»، و«نعم» يفتح «قيّم طلبك».
 */
test.describe("order receipt in chat", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const customer = randomUUID();
  const familyUser = randomUUID();
  const family = randomUUID();
  const product = randomUUID();
  const conversation = randomUUID();
  const order = randomUUID();
  const token = randomBytes(32).toString("hex");
  const familyToken = randomBytes(32).toString("hex");
  const phone = () =>
    "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");

  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
      )
    ).rows[0].id;
    for (const [id, role] of [
      [customer, "customer"],
      [familyUser, "producer"],
    ])
      await pool.query(
        "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'طرف الاستلام',$2,$3,now())",
        [id, phone(), role],
      );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة الاستلام',$4,$5,'approved')",
      [family, familyUser, `rcpt-${family}`, city, phone()],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,unit,status,visible,price) VALUES($1,$2,'جريش','وصف','صحن','available',true,30)",
      [product, family],
    );
    await pool.query(
      "INSERT INTO jdatna.conversations(id,customer_id,producer_id) VALUES($1,$2,$3)",
      [conversation, customer, family],
    );
    await pool.query(
      `INSERT INTO jdatna.order_requests(id,request_key,request_hash,user_id,producer_id,product_id,snapshot,customer_name,phone,quantity,meal,start_date,end_date,notes,status)
       VALUES($1,gen_random_uuid(),'chat',$2,$3,$4,jsonb_build_object('productName','جريش','unit','صحن','price',30),'عميل',$5,1,'occasion',current_date,current_date,'','completed')`,
      [order, customer, family, product, phone()],
    );
    await pool.query(
      "INSERT INTO jdatna.chat_orders(order_id,conversation_id,completed_at) VALUES($1,$2,now()-interval '2 hours')",
      [order, conversation],
    );
    await pool.query(
      "INSERT INTO jdatna.sessions(token_hash,user_id,expires_at) VALUES(encode(sha256(convert_to($1,'UTF8')),'hex'),$2,now()+interval '1 hour')",
      [token, customer],
    );
    await pool.query(
      "INSERT INTO jdatna.sessions(token_hash,user_id,expires_at) VALUES(encode(sha256(convert_to($1,'UTF8')),'hex'),$2,now()+interval '1 hour')",
      [familyToken, familyUser],
    );
  });
  test.afterAll(async () => {
    if (!pool) return;
    await pool.query(
      "DELETE FROM jdatna.sessions WHERE user_id=ANY($1::uuid[])",
      [[customer, familyUser]],
    );
    await pool.query("DELETE FROM jdatna.ratings WHERE order_id=$1", [order]);
    await pool.query(
      "DELETE FROM jdatna.notifications WHERE user_id=ANY($1::uuid[])",
      [[customer, familyUser]],
    );
    await pool.query("DELETE FROM jdatna.order_requests WHERE id=$1", [order]);
    // تأكيد الاستلام يكتب رسالة في المحادثة (9.18.8.2).
    await pool.query("DELETE FROM jdatna.messages WHERE conversation_id=$1", [
      conversation,
    ]);
    await pool.query("DELETE FROM jdatna.conversations WHERE id=$1", [
      conversation,
    ]);
    await pool.query("DELETE FROM jdatna.products WHERE id=$1", [product]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
      family,
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
      [customer, familyUser],
    ]);
    await pool.end();
  });

  test("the order card has a clear confirm button that leads to rating", async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([
      { name: "jdatna_session", value: token, url: baseURL },
    ]);
    await context.addInitScript((id) => {
      sessionStorage.setItem("jdatna:push-later", "1");
      // النافذة المنبثقة مغلقة في هذه الجلسة: الزر وحده يفتحها.
      sessionStorage.setItem("jdatna:receipts-dismissed", JSON.stringify([id]));
    }, order);
    await page.goto(`/messages?c=${conversation}`);
    const button = page.getByRole("button", {
      name: "✅ تأكيد الاستلام والتقييم",
    });
    await expect(button).toBeVisible();
    await button.click();
    const dialog = page.locator("dialog.order-receipt");
    await expect(
      dialog.getByRole("heading", { name: "هل استلمت طلبك؟" }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "نعم، استلمته" }).click();
    await expect(
      dialog.getByRole("heading", { name: "قيّم طلبك" }),
    ).toBeVisible();
  });

  test("the family waits for the customer's receipt before rating", async ({
    page,
    context,
    baseURL,
  }) => {
    await pool.query("DELETE FROM jdatna.ratings WHERE order_id=$1", [order]);
    await pool.query("DELETE FROM jdatna.order_receipts WHERE order_id=$1", [
      order,
    ]);
    await context.addCookies([
      { name: "jdatna_session", value: familyToken, url: baseURL },
    ]);
    await context.addInitScript(() =>
      sessionStorage.setItem("jdatna:push-later", "1"),
    );
    await page.goto(`/messages?c=${conversation}`);
    await expect(
      page.getByText("بانتظار تأكيد العميل للاستلام، وبعده تقيّم تعاملك معه."),
    ).toBeVisible();
    await expect(page.locator("dialog.order-receipt[open]")).toHaveCount(0);
    // بعد تأكيد العميل: «قيّم العميل» يفتح التقييم مباشرة.
    await pool.query(
      "INSERT INTO jdatna.order_receipts(order_id,user_id,confirmed_at) VALUES($1,$2,now())",
      [order, customer],
    );
    await page.reload();
    await page.waitForLoadState("networkidle");
    if (await page.locator("dialog.order-receipt[open]").count())
      await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "⭐ قيّم العميل" }).click();
    await expect(
      page
        .locator("dialog.order-receipt")
        .getByRole("heading", { name: /قيّم تعاملك مع/ }),
    ).toBeVisible();
  });
});
