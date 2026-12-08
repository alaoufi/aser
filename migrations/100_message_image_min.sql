-- صورة صغيرة جدًا بلون واحد قد تصير بعد المعالجة أقل من 100 بايت، فكانت تُرفض بخطأ داخلي.
-- الحد الأدنى للملف بعد المعالجة بايت واحد (فحص الملف المرفوع نفسه باقٍ في الخادم).
BEGIN;
ALTER TABLE jdatna.message_image DROP CONSTRAINT IF EXISTS message_image_size_check;
ALTER TABLE jdatna.message_image ADD CONSTRAINT message_image_size_check
  CHECK (size BETWEEN 1 AND 3145728);
ALTER TABLE jdatna.message_image DROP CONSTRAINT IF EXISTS message_image_data_check;
ALTER TABLE jdatna.message_image ADD CONSTRAINT message_image_data_check
  CHECK (octet_length(data) BETWEEN 1 AND 3145728);
COMMIT;
