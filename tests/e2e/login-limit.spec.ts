import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { hashPassword } from "../../src/server/credentials";

/**
 * لا قفل للحساب (قرار المالك 2026-11-25): بعد 5 محاولات خاطئة تظهر «تجاوزت الحد المسموح من
 * محاولات الدخول» وزر «لاستعادة كلمة المرور اضغط هنا» الذي يرسل رمز التحقق إلى الجوال المكتوب.
 * قاعدة اختبار معزولة فقط؛ إرسال الرمز نفسه مُعترَض في المتصفح (لا رسائل حقيقية).
 */
test.describe("login attempt limit", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const id = randomUUID();
  const phone =
    "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const local = "0" + phone.slice(4);
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at,password_hash) VALUES($1,'حد الدخول',$2,'customer',now(),$3) ON CONFLICT (id) DO NOTHING",
      [id, phone, await hashPassword("2468")],
    );
  });
  test.beforeEach(async () => {
    await pool.query(
      "DELETE FROM jdatna.site_settings WHERE key='text:login.limitBody'",
    );
    await pool.query(
      "DELETE FROM jdatna.rate_limits WHERE key LIKE 'password-%'",
    );
  });
  test.afterAll(async () => {
    await pool.query(
      "DELETE FROM jdatna.site_settings WHERE key='text:login.limitBody'",
    );
    await pool.query(
      "DELETE FROM jdatna.rate_limits WHERE key LIKE 'password-%'",
    );
    await pool.query("DELETE FROM jdatna.sessions WHERE user_id=$1", [id]);
    await pool.query("DELETE FROM jdatna.users WHERE id=$1", [id]);
    await pool.end();
  });

  test("five wrong passwords show the limit message and a button that sends the code", async ({
    page,
  }) => {
    const challengeId = randomUUID();
    let sent: { phone?: string; purpose?: string } = {};
    await page.route("**/api/auth/request-otp", async (route) => {
      sent = route.request().postDataJSON();
      await route.fulfill({ json: { challengeId } });
    });
    await page.goto("/login");
    const identifier = page.getByLabel("اسم المستخدم أو رقم الجوال");
    const tryWrong = async () => {
      await identifier.fill(local);
      await page.getByLabel("كلمة المرور", { exact: true }).fill("1111");
      await page.getByRole("button", { name: "دخول", exact: true }).click();
    };
    for (let i = 0; i < 4; i++) {
      await tryWrong();
      await expect(
        page.getByText("اسم الدخول أو كلمة المرور غير صحيحة"),
      ).toBeVisible();
    }
    // الخامسة: رسالة منبثقة واضحة فوق الصفحة.
    await tryWrong();
    const dialog = page.getByRole("dialog", {
      name: "تجاوزت الحد المسموح من محاولات الدخول",
    });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("رمز تحقق يصل إلى جوالك");
    await page.screenshot({ path: "test-results/login-limit.png" });
    // «إغلاق» يخفيها، وتبقى الرسالة والزر في الصفحة.
    await dialog.getByRole("button", { name: "إغلاق" }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("button", { name: "لاستعادة كلمة المرور اضغط هنا" }),
    ).toBeVisible();
    // محاولة أخرى تعيدها، وزرها يرسل الرمز مباشرة إلى الجوال المكتوب.
    await tryWrong();
    await expect(dialog).toBeVisible();
    await dialog
      .getByRole("button", { name: "لاستعادة كلمة المرور اضغط هنا" })
      .click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("textbox", { name: "رمز التحقق" }),
    ).toBeVisible();
    expect(sent).toEqual({ phone: local, purpose: "reset", channel: "sms" });
    await expect(
      page.getByRole("heading", { name: "نسيت كلمة المرور" }),
    ).toBeVisible();
    // الحساب ليس مقفلًا: لم يُكتب قفل في قاعدة البيانات.
    expect(
      (
        await pool.query(
          "SELECT login_locked_at FROM jdatna.users WHERE id=$1",
          [id],
        )
      ).rows[0].login_locked_at,
    ).toBeNull();
  });

  test("the limit message reads its wording from the site texts", async ({
    page,
  }) => {
    // قاعدة المالك: كل جملة في «نصوص الموقع»، وتعديلها يظهر في الرسالة دون برمجة.
    await pool.query(
      "INSERT INTO jdatna.site_settings(key,value) VALUES('text:login.limitBody','نص معدّل من نصوص الموقع للاختبار')",
    );
    await page.goto("/login");
    for (let i = 0; i < 5; i++) {
      await page.getByLabel("اسم المستخدم أو رقم الجوال").fill(local);
      await page.getByLabel("كلمة المرور", { exact: true }).fill("1111");
      await page.getByRole("button", { name: "دخول", exact: true }).click();
      if (i < 4)
        await expect(
          page.getByText("اسم الدخول أو كلمة المرور غير صحيحة"),
        ).toBeVisible();
    }
    const dialog = page.getByRole("dialog", {
      name: "تجاوزت الحد المسموح من محاولات الدخول",
    });
    await expect(dialog).toContainText("نص معدّل من نصوص الموقع للاختبار");
  });
});
