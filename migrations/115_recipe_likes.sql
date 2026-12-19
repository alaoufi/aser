-- الإعجاب بالطبخة في «مكتبة أكلات جدتنا» (طلب المالك 2026-12-19): زر «♡ سجّل إعجابك» للعضو المسجّل مرة واحدة،
-- والضغط ثانية يلغيه. جدول جديد فقط، ولا تغيير على بيانات قائمة.
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.recipe_likes (
  recipe_id uuid NOT NULL REFERENCES jdatna.recipes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES jdatna.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (recipe_id, user_id)
);
CREATE INDEX IF NOT EXISTS recipe_likes_user ON jdatna.recipe_likes(user_id);
COMMIT;
