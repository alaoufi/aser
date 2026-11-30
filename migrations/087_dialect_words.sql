-- «كلمات اللهجة» لـ«التفاهم» (المرحلة 1 من قائمة المالك 2026-11-22، بدأت 2026-11-30):
-- كلمات يكتبها العملاء في بحث «تصفح» ولا يفهمها الموقع تُحفظ جذورًا وأعدادًا فقط (بلا النص ولا صاحبه)،
-- والإدارة تربط الكلمة بأكلة من الدليل أو بقسم، أو تجعلها «كلمة عامة» تُتجاهل، أو تحظرها.
CREATE TABLE IF NOT EXISTS jdatna.dialect_words (
  word text PRIMARY KEY CHECK (char_length(word) BETWEEN 2 AND 40),
  status text NOT NULL DEFAULT 'learning' CHECK (status IN ('learning','approved','ignored','blocked')),
  target_kind text CHECK (target_kind IN ('dish','category')),
  target text CHECK (char_length(target) <= 200),
  hits integer NOT NULL DEFAULT 0,
  last_seen_at timestamptz,
  updated_by uuid REFERENCES jdatna.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'approved' OR (target_kind IS NOT NULL AND target IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS dialect_words_status ON jdatna.dialect_words(status, hits DESC);

-- صلاحية القسم للمدير المخصص.
ALTER TABLE jdatna.users DROP CONSTRAINT IF EXISTS users_permissions_known;
ALTER TABLE jdatna.users ADD CONSTRAINT users_permissions_known CHECK (
  permissions <@ ARRAY['views','ads','security','backups','activity','approvals','producers','orders',
    'contracts','reports','deleted-chats','suggestions','products','categories','product-fields',
    'locations','coverage','template','texts','app','menu-layout','integrations','verification','review',
    'invites','certificates','dialect']::text[]
);
