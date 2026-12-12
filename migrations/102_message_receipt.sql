-- السند في المحادثة (طلب المالك 2026-12-12): سند تحويل أو إيصال، صورة أو PDF، بدقته الأصلية ويُحمَّل.
-- يرفعه الطرفان. الملف في التخزين الخاص (R2) مشفّرًا، أو في القاعدة إن لم يُهيأ التخزين، كالصور والصوت.
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.message_receipt (
  message_id uuid PRIMARY KEY REFERENCES jdatna.messages(id) ON DELETE CASCADE,
  mime text NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  file_name text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 120),
  size integer NOT NULL CHECK (size BETWEEN 1 AND 10485760),
  width integer CHECK (width BETWEEN 1 AND 10000),
  height integer CHECK (height BETWEEN 1 AND 10000),
  data bytea CHECK (octet_length(data) BETWEEN 1 AND 10485760),
  object_key text CHECK (object_key ~ '^private/chat-media/[0-9a-f-]{36}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((data IS NULL) <> (object_key IS NULL))
);
COMMIT;
