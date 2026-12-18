-- مراسلة الأعضاء والأسر من الإدارة (طلب المالك 2026-12-18): رسالة بعنوان ونص وصورة ورابط اختياريين،
-- لعضو أو أكثر أو للجميع. جدولان جديدان فقط، ولا تغيير على بيانات قائمة (إضافة صلاحية «messages» إلى قائمة الصلاحيات المعروفة).
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.admin_messages (
  id uuid PRIMARY KEY,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  image_key text,
  link_url text CHECK (link_url IS NULL OR (link_url ~ '^https://' AND char_length(link_url) <= 500)),
  audience text NOT NULL CHECK (audience IN ('members','families','both')),
  target text NOT NULL CHECK (target IN ('all','selected')),
  sent_by uuid REFERENCES jdatna.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS jdatna.admin_message_recipients (
  message_id uuid NOT NULL REFERENCES jdatna.admin_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES jdatna.users(id) ON DELETE CASCADE,
  read_at timestamptz,
  PRIMARY KEY (message_id, user_id)
);
CREATE INDEX IF NOT EXISTS admin_message_recipients_user ON jdatna.admin_message_recipients(user_id);
ALTER TABLE jdatna.users DROP CONSTRAINT IF EXISTS users_permissions_known;
ALTER TABLE jdatna.users ADD CONSTRAINT users_permissions_known CHECK (
  permissions <@ ARRAY['views','ads','security','backups','activity','approvals','producers','orders',
    'contracts','reports','deleted-chats','chats','suggestions','products','categories','product-fields',
    'locations','coverage','template','texts','app','menu-layout','integrations','verification','review',
    'invites','certificates','dialect','settings','support','moderation','traffic','recipes','messages']::text[]
);
COMMIT;
