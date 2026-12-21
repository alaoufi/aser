-- ترتيب الأقسام بالأسهم من الإدارة (طلب المالك 2026-12-21: «لا يوجد ترتيب للأقسام، أسهم»).
-- عمود اختياري جديد؛ الفارغ يبقى على الترتيب السابق. لا تغيير على بيانات قائمة.
BEGIN;
ALTER TABLE jdatna.categories ADD COLUMN IF NOT EXISTS sort_order integer;
COMMIT;
