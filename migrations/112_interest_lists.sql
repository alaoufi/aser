-- «قائمة المهتمين مع أسرة …» (طلب المالك 2026-12-18): العميل ينضم بنفسه لقائمة أي أسرة، أو تدعوه الأسرة
-- (ومع كل طلب منتج تصله دعوة) فيقبل أو يرفض. الأسرة ترسل لقائمتها منتجًا جديدًا أو عرضًا. جدولان جديدان فقط،
-- ولا تغيير على بيانات قائمة.
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.interest_members (
  producer_id uuid NOT NULL REFERENCES jdatna.producer_profiles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES jdatna.users(id) ON DELETE CASCADE,
  -- member: في القائمة. invited: دعوة تنتظر رده. declined: رفض أو خرج (لا تُعاد دعوته تلقائيًا).
  status text NOT NULL CHECK (status IN ('member','invited','declined')),
  invited_at timestamptz,
  joined_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (producer_id, user_id)
);
CREATE INDEX IF NOT EXISTS interest_members_user ON jdatna.interest_members(user_id, status);
CREATE TABLE IF NOT EXISTS jdatna.interest_broadcasts (
  id uuid PRIMARY KEY,
  producer_id uuid NOT NULL REFERENCES jdatna.producer_profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  product_id uuid REFERENCES jdatna.products(id) ON DELETE SET NULL,
  recipients integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS interest_broadcasts_producer ON jdatna.interest_broadcasts(producer_id, created_at DESC);
COMMIT;
