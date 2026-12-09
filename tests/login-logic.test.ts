import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accountPage,
  homeFor,
  inviteFromCookie,
  isIntlPhone,
  loginTitle,
  looksLikePhone,
  otpChannelFor,
  otpPurpose,
  signupIntentPage,
} from "../src/components/forms/login/login-logic";

test("login: account pages and where signup continues", () => {
  assert.equal(homeFor("admin"), "/admin");
  assert.equal(homeFor("producer"), "/dashboard");
  assert.equal(homeFor("courier"), "/courier");
  assert.equal(homeFor("customer"), "/orders");
  // ما يطلبه الخادم يُتبع فقط إن طابق صفحة الحساب.
  assert.equal(accountPage({ role: "customer" }, "/orders"), "/orders");
  assert.equal(accountPage({ role: "customer" }, "/admin"), "/orders");
  assert.equal(accountPage({ role: "admin" }), "/admin");
  // نية «أسرة» أو «مندوب» لعميل جديد في التسجيل فقط.
  assert.equal(
    signupIntentPage({ role: "customer" }, "signup", "family"),
    "/register",
  );
  assert.equal(
    signupIntentPage({ role: "customer" }, "signup", "courier"),
    "/courier",
  );
  assert.equal(
    signupIntentPage({ role: "customer" }, "signup", "customer"),
    null,
  );
  assert.equal(
    signupIntentPage({ role: "customer" }, "password", "family"),
    null,
  );
  assert.equal(
    signupIntentPage({ role: "producer" }, "signup", "family"),
    null,
  );
});

test("login: the verification code channel and purpose", () => {
  assert.equal(isIntlPhone("+971501234567"), true);
  assert.equal(isIntlPhone("00971501234567"), true);
  assert.equal(isIntlPhone("+966501234567"), false);
  assert.equal(isIntlPhone("0501234567"), false);
  // واتساب مطفأ: رسالة نصية دائمًا.
  assert.equal(otpChannelFor("+971501234567", false, "whatsapp"), "sms");
  // مفعّل: اختيار العضو، والرقم من خارج المملكة واتساب دائمًا.
  assert.equal(otpChannelFor("0501234567", true, "whatsapp"), "whatsapp");
  assert.equal(otpChannelFor("0501234567", true, "sms"), "sms");
  assert.equal(otpChannelFor("+971501234567", true, "sms"), "whatsapp");
  assert.equal(otpPurpose("signup"), "signup");
  assert.equal(otpPurpose("recover"), "reset");
  assert.equal(otpPurpose("password"), "reset");
});

test("login: titles, phone-like identifiers and the invite cookie", () => {
  assert.equal(loginTitle("password", false), "الدخول إلى أكلات جدتنا");
  assert.equal(loginTitle("signup", false), "حساب جديد في أكلات جدتنا");
  assert.equal(loginTitle("recover", false), "نسيت كلمة المرور");
  assert.equal(loginTitle("signup", true), "إعداد بيانات الدخول");
  assert.equal(looksLikePhone("0501234567"), true);
  assert.equal(looksLikePhone("٠٥٠١٢٣٤٥٦٧"), true);
  assert.equal(looksLikePhone("+966 50 123 4567"), true);
  assert.equal(looksLikePhone("sara.k"), false);
  assert.equal(looksLikePhone("12345"), false);
  assert.equal(inviteFromCookie("a=1; jdatna_ref=1234; b=2"), "1234");
  // السلوك كما كان: أول سبعة أرقام (رقم العضو سبعة أرقام على الأكثر).
  assert.equal(inviteFromCookie("jdatna_ref=12345678"), "1234567");
  assert.equal(inviteFromCookie("xjdatna_ref=12"), "");
});
