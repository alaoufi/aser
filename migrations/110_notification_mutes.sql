-- إيقاف إشعارات بعينها (طلب المالك 2026-12-18): الأسرة توقف ما تختاره من إشعارات التقييم والإعجاب والمتابعة.
-- جدول جديد فقط، ولا تغيير على بيانات قائمة. وجود الصف = الإشعار موقوف؛ ويُحذف مع حذف العضو.
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.notification_mutes (
  user_id uuid NOT NULL REFERENCES jdatna.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('rating','like','follow')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind)
);
COMMIT;
