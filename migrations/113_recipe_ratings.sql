-- تقييم الطبخة في «مكتبة أكلات جدتنا» (طلب المالك 2026-12-19): كل عضو مسجّل يقيّم الطبخة المنشورة من 1 إلى 5
-- نجوم مرة واحدة ويعدّل تقييمه، والكاتب لا يقيّم طبخته. جدول جديد فقط، ولا تغيير على بيانات قائمة.
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.recipe_ratings (
  recipe_id uuid NOT NULL REFERENCES jdatna.recipes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES jdatna.users(id) ON DELETE CASCADE,
  stars smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (recipe_id, user_id)
);
CREATE INDEX IF NOT EXISTS recipe_ratings_user ON jdatna.recipe_ratings(user_id);
COMMIT;
