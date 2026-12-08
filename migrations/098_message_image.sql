-- الصور في المحادثات (طلب المالك 2026-12-08)، وحفظ الصوت والصور في التخزين الخاص (R2) مشفّرة.
-- الرسالة نفسها تبقى نصًا («📷 صورة» أو التعليق) فتعمل المعاينة والإشعار كما هي.
-- الملف في R2 (object_key) عند تهيئة التخزين، وإلا في قاعدة البيانات (data) كما كان الصوت؛
-- ولا بد من أحدهما فقط. الرسائل الصوتية السابقة تبقى في قاعدة البيانات كما هي.
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.message_image (
  message_id uuid PRIMARY KEY REFERENCES jdatna.messages(id) ON DELETE CASCADE,
  mime text NOT NULL CHECK (mime = 'image/webp'),
  width integer NOT NULL CHECK (width BETWEEN 1 AND 4000),
  height integer NOT NULL CHECK (height BETWEEN 1 AND 4000),
  size integer NOT NULL CHECK (size BETWEEN 100 AND 3145728),
  data bytea CHECK (octet_length(data) BETWEEN 100 AND 3145728),
  object_key text CHECK (object_key ~ '^private/chat-media/[0-9a-f-]{36}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((data IS NULL) <> (object_key IS NULL))
);
ALTER TABLE jdatna.message_voice ALTER COLUMN data DROP NOT NULL;
ALTER TABLE jdatna.message_voice ADD COLUMN IF NOT EXISTS object_key text
  CHECK (object_key ~ '^private/chat-media/[0-9a-f-]{36}$');
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'message_voice_stored_once') THEN
    ALTER TABLE jdatna.message_voice ADD CONSTRAINT message_voice_stored_once
      CHECK ((data IS NULL) <> (object_key IS NULL));
  END IF;
END $$;
COMMIT;
