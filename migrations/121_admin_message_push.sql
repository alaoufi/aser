-- تقرير وصول رسالة الإدارة إلى الجوالات (بلاغ المالك 2026-12-22: الرسالة لم تصل إشعارًا والتطبيق مغلق).
-- عمودان اختياريان جديدان؛ الرسائل القديمة تبقى فارغة فيهما. لا تغيير على بيانات قائمة.
BEGIN;
ALTER TABLE jdatna.admin_message_recipients ADD COLUMN IF NOT EXISTS push_devices integer;
ALTER TABLE jdatna.admin_message_recipients ADD COLUMN IF NOT EXISTS push_sent integer;
COMMIT;
