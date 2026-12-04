-- «رسائل المستخدمين» (المرحلة 2 من قائمة المالك 2026-11-22، بدأت 2026-12-02): رسائل الأعضاء إلى الإدارة
-- وردودها في محادثة واحدة لكل موضوع. جدولان جديدان، وصلاحية «support» للمدير المخصص.
CREATE TABLE IF NOT EXISTS jdatna.support_tickets (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES jdatna.users(id) ON DELETE CASCADE,
  topic text NOT NULL CHECK (topic IN ('support','complaint','suggestion','admin')),
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 3 AND 120),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_read_at timestamptz NOT NULL DEFAULT now(),
  admin_read_at timestamptz
);
CREATE INDEX IF NOT EXISTS support_tickets_user ON jdatna.support_tickets(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_status ON jdatna.support_tickets(status, updated_at DESC);
CREATE TABLE IF NOT EXISTS jdatna.support_messages (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES jdatna.support_tickets(id) ON DELETE CASCADE,
  from_admin boolean NOT NULL,
  sender_id uuid REFERENCES jdatna.users(id) ON DELETE SET NULL,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 2 AND 3000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_messages_ticket ON jdatna.support_messages(ticket_id, created_at);

ALTER TABLE jdatna.users DROP CONSTRAINT IF EXISTS users_permissions_known;
ALTER TABLE jdatna.users ADD CONSTRAINT users_permissions_known CHECK (
  permissions <@ ARRAY['views','ads','security','backups','activity','approvals','producers','orders',
    'contracts','reports','deleted-chats','suggestions','products','categories','product-fields',
    'locations','coverage','template','texts','app','menu-layout','integrations','verification','review',
    'invites','certificates','dialect','settings','support']::text[]
);
