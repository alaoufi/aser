-- عدادات الطبخة (طلب المالك 2026-12-20): تنزيلات الـ PDF ومرات المشاركة، بجانب عدد الإعجابات.
-- جدول جديد فقط، ولا تغيير على بيانات قائمة.
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.recipe_counters (
  recipe_id uuid PRIMARY KEY REFERENCES jdatna.recipes(id) ON DELETE CASCADE,
  pdf_downloads integer NOT NULL DEFAULT 0 CHECK (pdf_downloads >= 0),
  shares integer NOT NULL DEFAULT 0 CHECK (shares >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
