-- متابعة الأسرة والإعجاب بها (طلب المالك 2026-12-17). جدولان جديدان فقط، ولا تغيير على بيانات قائمة.
-- عضو واحد = متابعة واحدة وإعجاب واحد لكل أسرة؛ يُحذفان مع حذف العضو أو الأسرة.
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.family_follows (
  producer_id uuid NOT NULL REFERENCES jdatna.producer_profiles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES jdatna.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (producer_id, user_id)
);
CREATE INDEX IF NOT EXISTS family_follows_user ON jdatna.family_follows(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS jdatna.family_likes (
  producer_id uuid NOT NULL REFERENCES jdatna.producer_profiles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES jdatna.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (producer_id, user_id)
);
CREATE INDEX IF NOT EXISTS family_likes_user ON jdatna.family_likes(user_id, created_at DESC);
COMMIT;
