-- «مراقبة التقييمات والمحادثات» (المرحلة 2، قرار المالك 2026-12-04):
-- التقييم يُخفى بسبب ولا يُحذف؛ والرسائل المشبوهة وحدها تُعلَّم للإدارة (لا تُقرأ المحادثات كلها).
ALTER TABLE jdatna.ratings ADD COLUMN IF NOT EXISTS hidden_at timestamptz;
ALTER TABLE jdatna.ratings ADD COLUMN IF NOT EXISTS hidden_by uuid REFERENCES jdatna.users(id) ON DELETE SET NULL;
ALTER TABLE jdatna.ratings ADD COLUMN IF NOT EXISTS hidden_reason text NOT NULL DEFAULT ''
  CHECK (length(hidden_reason) <= 300);
CREATE INDEX IF NOT EXISTS ratings_recent ON jdatna.ratings(created_at DESC);

CREATE TABLE IF NOT EXISTS jdatna.message_flags (
  message_id uuid PRIMARY KEY REFERENCES jdatna.messages(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES jdatna.conversations(id) ON DELETE CASCADE,
  reasons text[] NOT NULL CHECK (cardinality(reasons) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES jdatna.users(id) ON DELETE SET NULL,
  decision text CHECK (decision IN ('ok','warned','blocked')),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 300)
);
CREATE INDEX IF NOT EXISTS message_flags_open ON jdatna.message_flags(created_at DESC) WHERE reviewed_at IS NULL;

ALTER TABLE jdatna.users DROP CONSTRAINT IF EXISTS users_permissions_known;
ALTER TABLE jdatna.users ADD CONSTRAINT users_permissions_known CHECK (
  permissions <@ ARRAY['views','ads','security','backups','activity','approvals','producers','orders',
    'contracts','reports','deleted-chats','suggestions','products','categories','product-fields',
    'locations','coverage','template','texts','app','menu-layout','integrations','verification','review',
    'invites','certificates','dialect','settings','support','moderation']::text[]
);
