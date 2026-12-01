-- صفحة «الإعدادات» بتبويبات (قرار المالك 2026-12-01): صلاحية مستقلة للمدير المخصص.
-- القيم نفسها في site_settings بمفاتيح «setting.*» (نص)، ولا جدول جديد.
ALTER TABLE jdatna.users DROP CONSTRAINT IF EXISTS users_permissions_known;
ALTER TABLE jdatna.users ADD CONSTRAINT users_permissions_known CHECK (
  permissions <@ ARRAY['views','ads','security','backups','activity','approvals','producers','orders',
    'contracts','reports','deleted-chats','suggestions','products','categories','product-fields',
    'locations','coverage','template','texts','app','menu-layout','integrations','verification','review',
    'invites','certificates','dialect','settings']::text[]
);
