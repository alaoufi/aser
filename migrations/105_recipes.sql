-- «مكتبة الطبخات» (طلب المالك 2026-12-16): أي عضو مسجّل يضيف طبخة، وتراجعها الإدارة قبل نشرها.
-- جداول جديدة فقط، ولا تغيير على بيانات قائمة (إضافة صلاحية «recipes» ومصدر صندوق الإشعارات نفسه).
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.recipes (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES jdatna.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  ingredients text NOT NULL CHECK (char_length(ingredients) BETWEEN 3 AND 5000),
  method text NOT NULL CHECK (char_length(method) BETWEEN 3 AND 10000),
  benefits text NOT NULL DEFAULT '' CHECK (char_length(benefits) <= 3000),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 3000),
  author_name text NOT NULL CHECK (char_length(author_name) BETWEEN 2 AND 80),
  use_real_name boolean NOT NULL DEFAULT false,
  allow_share boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  review_note text NOT NULL DEFAULT '' CHECK (char_length(review_note) <= 300),
  reviewed_by uuid REFERENCES jdatna.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS recipes_public ON jdatna.recipes(reviewed_at DESC) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS recipes_pending ON jdatna.recipes(created_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS recipes_user ON jdatna.recipes(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS jdatna.recipe_images (
  id uuid PRIMARY KEY,
  recipe_id uuid NOT NULL REFERENCES jdatna.recipes(id) ON DELETE CASCADE,
  object_key text NOT NULL,
  mime text NOT NULL DEFAULT 'image/webp',
  size integer NOT NULL CHECK (size > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS recipe_images_recipe ON jdatna.recipe_images(recipe_id, created_at);

ALTER TABLE jdatna.users DROP CONSTRAINT IF EXISTS users_permissions_known;
ALTER TABLE jdatna.users ADD CONSTRAINT users_permissions_known CHECK (
  permissions <@ ARRAY['views','ads','security','backups','activity','approvals','producers','orders',
    'contracts','reports','deleted-chats','chats','suggestions','products','categories','product-fields',
    'locations','coverage','template','texts','app','menu-layout','integrations','verification','review',
    'invites','certificates','dialect','settings','support','moderation','traffic','recipes']::text[]
);
ALTER TABLE jdatna.admin_inbox DROP CONSTRAINT IF EXISTS admin_inbox_source_check;
ALTER TABLE jdatna.admin_inbox ADD CONSTRAINT admin_inbox_source_check CHECK (source IN
  ('approvals','support','moderation','security','sms','suggestions','reports','producers','recipes'));
COMMIT;
