-- اعتماد الأسرة أو المندوب يُغلق طلبه في كل مكان (قرار المالك 2026-12-07): أي مشرف يعتمد، فينتقل الإشعار من جرس
-- كل أعضاء الإدارة إلى «صندوق الإشعارات» ويقل العدّاد، ويظهر في صندوق الإدارة «معالَج» بمن اعتمد ومتى.
-- handled_at: عولج من مكانه؛ لا يظهر في الجرس ولا يُعد، ويبقى في صندوق العضو.
ALTER TABLE jdatna.notifications ADD COLUMN IF NOT EXISTS handled_at timestamptz;
CREATE INDEX IF NOT EXISTS notifications_open_tag ON jdatna.notifications(tag)
  WHERE tag IS NOT NULL AND handled_at IS NULL;

-- السابقة: إشعارات طلبات الاعتماد لم تكن مربوطة بالأسرة أو المندوب. تُغلق ما لم يعد معلّقًا:
-- برابط الأسرة: ما دامت الأسرة لا تنتظر الاعتماد ولا مستند لها بانتظار المراجعة.
-- بلا رابط أسرة: ما دام لا أسرة ولا مندوب بانتظار الاعتماد.
UPDATE jdatna.notifications n SET handled_at = now(), read_at = COALESCE(n.read_at, now())
WHERE n.handled_at IS NULL
  AND n.tag IN ('family-approval', 'courier-approval')
  AND CASE
    WHEN n.url ~ '^/admin/producers\?family=[0-9a-f-]{36}$' THEN NOT EXISTS (
      SELECT 1 FROM jdatna.producer_profiles p
      WHERE p.id = substring(n.url FROM 'family=([0-9a-f-]{36})')::uuid
        AND (p.status = 'pending' OR (
          SELECT v.decision FROM jdatna.producer_verifications v
          WHERE v.producer_id = p.id ORDER BY v.created_at DESC LIMIT 1) = 'pending'))
    ELSE NOT EXISTS (SELECT 1 FROM jdatna.producer_profiles WHERE status = 'pending')
      AND NOT EXISTS (SELECT 1 FROM jdatna.courier_profiles WHERE status = 'pending')
  END;

UPDATE jdatna.admin_inbox i SET handled_at = now(), handled_note = 'عولج سابقًا',
  seen_at = COALESCE(i.seen_at, now())
WHERE i.handled_at IS NULL AND i.source = 'approvals' AND i.direction = 'in' AND i.tag IS NULL
  AND CASE
    WHEN i.url ~ '^/admin/producers\?family=[0-9a-f-]{36}$' THEN NOT EXISTS (
      SELECT 1 FROM jdatna.producer_profiles p
      WHERE p.id = substring(i.url FROM 'family=([0-9a-f-]{36})')::uuid
        AND (p.status = 'pending' OR (
          SELECT v.decision FROM jdatna.producer_verifications v
          WHERE v.producer_id = p.id ORDER BY v.created_at DESC LIMIT 1) = 'pending'))
    ELSE NOT EXISTS (SELECT 1 FROM jdatna.producer_profiles WHERE status = 'pending')
      AND NOT EXISTS (SELECT 1 FROM jdatna.courier_profiles WHERE status = 'pending')
  END;
