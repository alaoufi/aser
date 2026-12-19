-- «طباعة كتاب» من مكتبة الطبخات (طلب المالك 2026-12-19): الإدارة تختار الطبخات المعتمدة وترتبها في فصول، وتعدّل
-- نصوصها في نسخة الكتاب وحدها، وتكتب بيانات التسجيل (ردمك، رقم الإيداع، الناشر…). مسودات الكتب تُحفظ هنا.
-- جدول جديد فقط، ولا تغيير على بيانات قائمة.
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.recipe_books (
  id uuid PRIMARY KEY,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  -- البيانات والنصوص والفصول وطبخاتها المنسوخة (نسخة الكتاب، لا تغيّر الطبخة المنشورة).
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES jdatna.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS recipe_books_updated ON jdatna.recipe_books(updated_at DESC);
COMMIT;
