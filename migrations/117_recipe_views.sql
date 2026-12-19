-- عدّاد مشاهدات الطبخة (طلب المالك 2026-12-20) بجانب الإعجابات وتنزيلات PDF والمشاركات.
-- عمود جديد في جدول العدادات الجديد (116)، بقيمة صفرية؛ لا تغيير على بيانات قائمة.
BEGIN;
ALTER TABLE jdatna.recipe_counters
  ADD COLUMN IF NOT EXISTS views integer NOT NULL DEFAULT 0 CHECK (views >= 0);
COMMIT;
