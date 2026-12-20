-- تنبيه قبل انتهاء مهلة المستندات بعشرة أيام (طلب المالك 2026-12-20): وقت إرساله لكل مهلة، فلا يتكرر.
-- عمود جديد اختياري فقط؛ لا تغيير على بيانات قائمة.
BEGIN;
ALTER TABLE jdatna.producer_profiles
  ADD COLUMN IF NOT EXISTS docs_soon_notified_at timestamptz;
COMMIT;
