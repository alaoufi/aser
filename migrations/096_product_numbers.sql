-- «رقم المنتج» (طلب المالك 2026-12-08): رقم قصير ثابت لكل منتج يظهر في صفحته وفي رسالة المشاركة، فيُعرف المنتج
-- المقصود بدقة. يبدأ من 1 بترتيب الإضافة، ولا يُعاد استخدامه بعد الحذف.
CREATE SEQUENCE IF NOT EXISTS jdatna.product_no_seq;
ALTER TABLE jdatna.products ADD COLUMN IF NOT EXISTS product_no bigint;
UPDATE jdatna.products x SET product_no = n.no
FROM (SELECT id, row_number() OVER (ORDER BY created_at, id) AS no FROM jdatna.products) n
WHERE n.id = x.id AND x.product_no IS NULL;
SELECT setval('jdatna.product_no_seq', GREATEST((SELECT max(product_no) FROM jdatna.products), 0) + 1, false);
ALTER SEQUENCE jdatna.product_no_seq OWNED BY jdatna.products.product_no;
ALTER TABLE jdatna.products ALTER COLUMN product_no SET DEFAULT nextval('jdatna.product_no_seq');
ALTER TABLE jdatna.products ALTER COLUMN product_no SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS products_product_no ON jdatna.products(product_no);
-- حساب التطبيق يأخذ الرقم التالي عند إضافة منتج (مثل تسلسلات أرقام الأعضاء).
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jdatna_app') THEN
    GRANT USAGE, SELECT ON SEQUENCE jdatna.product_no_seq TO jdatna_app;
  END IF;
END $$;
