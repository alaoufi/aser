import { test } from "node:test";
import assert from "node:assert/strict";
import { createOtp, otpCodePattern } from "../src/server/otp";
// قرار المالك 2026-12-01: رمز التحقق أربعة أرقام (كان ستة)، من 0000 إلى 9999.
test("OTP codes are four digits", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 5000; i++) {
    const code = createOtp();
    assert.match(code, /^\d{4}$/);
    seen.add(code[0]);
  }
  // الصفر في أوله ممكن: 10000 احتمال لا 9000.
  assert.ok(seen.has("0"));
  for (const code of ["123", "12345", "123456", "abcd", "12 3"])
    assert.equal(otpCodePattern.test(code), false);
  assert.equal(otpCodePattern.test("0427"), true);
  assert.equal(otpCodePattern.test("1234"), true);
});
