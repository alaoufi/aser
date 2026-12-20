-- تصنيف الطبخة بأقسام الأكلات نفسها (طلب المالك 2026-12-20): «القائمة بدون صور، فقط الطبخة والاسم والتصنيف».
-- عمود اختياري جديد؛ الطبخات القائمة تبقى بلا تصنيف حتى يعدّلها كاتبها. حذف القسم لا يحذف الطبخة بل يفرغ تصنيفها.
BEGIN;
ALTER TABLE jdatna.recipes
  ADD COLUMN IF NOT EXISTS category_id text REFERENCES jdatna.categories(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS recipes_category ON jdatna.recipes(category_id) WHERE status = 'approved';
COMMIT;
