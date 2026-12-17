-- فهارس إضافية فقط (مراجعة الأداء 2026-12-18، الدفعة الرابعة): لا تغيير على أي بيانات.
-- قوائم المنتجات كلها مرتبة بالأحدث بعد شرط «ظاهر وغير محذوف»، وكانت تمسح الجدول ثم ترتبه.
BEGIN;
CREATE INDEX IF NOT EXISTS products_listed_recent
  ON jdatna.products (created_at DESC, id)
  WHERE visible AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS products_producer_listed
  ON jdatna.products (producer_id, created_at DESC)
  WHERE visible AND deleted_at IS NULL;
-- مفاتيح أجنبية بلا فهرس: تبطئ حذف الحساب أو المنتج مع كبر البيانات.
CREATE INDEX IF NOT EXISTS messages_sender_idx ON jdatna.messages (sender_id);
CREATE INDEX IF NOT EXISTS offers_product_idx ON jdatna.offers (product_id);
COMMIT;
