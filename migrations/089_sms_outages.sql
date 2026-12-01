-- رصد انقطاع خدمة الرسائل النصية (قرار المالك 2026-12-01): مؤشر الربط، وإشعار الإدارة عند التوقف،
-- وجدول الانقطاعات ومدتها لمحاسبة مقدّم الخدمة. ended_at فارغ: الانقطاع ما زال قائمًا.
CREATE TABLE IF NOT EXISTS jdatna.sms_outages (
  id uuid PRIMARY KEY,
  provider text NOT NULL CHECK (char_length(provider) <= 40),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  detected_by text NOT NULL CHECK (detected_by IN ('send','check')),
  reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 300),
  failures integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS sms_outages_recent ON jdatna.sms_outages(started_at DESC);
-- انقطاع واحد قائم في الوقت نفسه.
CREATE UNIQUE INDEX IF NOT EXISTS sms_outages_one_open ON jdatna.sms_outages((ended_at IS NULL)) WHERE ended_at IS NULL;
