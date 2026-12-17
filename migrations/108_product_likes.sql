-- الإعجاب بالمنتج (طلب المالك 2026-12-17). جدول جديد فقط، ولا تغيير على بيانات قائمة.
-- عضو واحد = إعجاب واحد لكل منتج؛ يُحذف مع حذف العضو أو المنتج.
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.product_likes (
  product_id uuid NOT NULL REFERENCES jdatna.products(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES jdatna.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, user_id)
);
CREATE INDEX IF NOT EXISTS product_likes_user ON jdatna.product_likes(user_id, created_at DESC);
COMMIT;
