-- «صندوق الإشعارات» في لوحة الإدارة (طلب المالك 2026-12-05): كل إشعار يُرسل لأعضاء الإدارة يُحفظ مرة واحدة
-- مشتركًا بينهم، بمصدره ونصه وتاريخه، ومن اطّلع عليه، ومن عالجه ومتى. غير المعالَج يبقى بالأعلى.
CREATE TABLE IF NOT EXISTS jdatna.admin_inbox (
  id uuid PRIMARY KEY,
  source text NOT NULL CHECK (source IN ('approvals','support','moderation','security','sms','suggestions')),
  -- من يراه: صلاحية القسم، أو null للمدير الكامل وحده، أو '*' لكل أعضاء الإدارة.
  perm text,
  title text NOT NULL CHECK (char_length(title) <= 200),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 1000),
  url text NOT NULL DEFAULT '/admin' CHECK (char_length(url) <= 500),
  tag text,
  -- تكرار الإشعار نفسه قبل معالجته (رسالة ثانية في التذكرة نفسها مثلًا) يحدّث الصف ويزيد العدد.
  repeats int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz,
  seen_by uuid REFERENCES jdatna.users(id) ON DELETE SET NULL,
  handled_at timestamptz,
  handled_by uuid REFERENCES jdatna.users(id) ON DELETE SET NULL,
  handled_note text NOT NULL DEFAULT '' CHECK (char_length(handled_note) <= 300)
);
CREATE INDEX IF NOT EXISTS admin_inbox_recent ON jdatna.admin_inbox(updated_at DESC);
CREATE INDEX IF NOT EXISTS admin_inbox_open_tag ON jdatna.admin_inbox(tag) WHERE handled_at IS NULL;

-- جرس العضو: غير المقروء أولًا ثم الأحدث.
CREATE INDEX IF NOT EXISTS notifications_user_unread ON jdatna.notifications(user_id, created_at DESC) WHERE read_at IS NULL;
