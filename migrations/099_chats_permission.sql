-- صلاحية «كل المحادثات (اطلاع)» (قرار المالك 2026-12-08). لا تُعطى تلقائيًا لأحد:
-- المدير العام يملكها، والمدير المخصص بعد أن يختارها له المدير العام.
BEGIN;
ALTER TABLE jdatna.users DROP CONSTRAINT IF EXISTS users_permissions_known;
ALTER TABLE jdatna.users ADD CONSTRAINT users_permissions_known CHECK (
  permissions <@ ARRAY['views','ads','security','backups','activity','approvals','producers','orders',
    'contracts','reports','deleted-chats','chats','suggestions','products','categories','product-fields',
    'locations','coverage','template','texts','app','menu-layout','integrations','verification','review',
    'invites','certificates','dialect','settings','support','moderation','traffic']::text[]
);
COMMIT;
