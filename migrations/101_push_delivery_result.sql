-- نتيجة آخر إرسال لكل جهاز (طلب المالك 2026-12-09: «جربته ما يرسل اشعارات»): ماذا ردّت خدمة
-- Google/المتصفح أو Apple، ليُعرف أين يتعطل الإشعار. إضافات فقط.
BEGIN;
ALTER TABLE jdatna.push_subscriptions
  ADD COLUMN IF NOT EXISTS last_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_status integer,
  ADD COLUMN IF NOT EXISTS last_error text CHECK (char_length(last_error) <= 300);
ALTER TABLE jdatna.apns_devices
  ADD COLUMN IF NOT EXISTS last_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_status integer,
  ADD COLUMN IF NOT EXISTS last_error text CHECK (char_length(last_error) <= 300);
COMMIT;
