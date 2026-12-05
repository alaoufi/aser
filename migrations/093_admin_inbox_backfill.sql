-- «صندوق الإشعارات» (9.18.4.6، طلب المالك 2026-12-06): الصندوق بدأ فارغًا في 9.18.4.5، والإشعارات الإدارية
-- السابقة بقيت في جرس كل عضو. تُنقل هنا مرة واحدة: الإشعار الذي وصل لعدة أعضاء صف واحد، ومن قرأه أولًا هو من اطّلع.
-- قرار المالك: الحالة حسب الواقع. يبقى «غير معالَج» ما زال معلّقًا (أسرة أو مندوب ينتظر الاعتماد، رسالة مستخدم
-- مفتوحة، رسالة مشبوهة بلا قرار)، وما عداه «معالَج» بمن عالجه متى عُرف، وبملاحظة «إشعار سابق».

-- 0) «أرشفة» (طلب المالك 2026-12-06): المؤرشف يختفي من القائمة والعدد ويبقى في «المؤرشفة»، ويرجع إن تكرر.
ALTER TABLE jdatna.admin_inbox ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE jdatna.admin_inbox ADD COLUMN IF NOT EXISTS archived_by uuid REFERENCES jdatna.users(id) ON DELETE SET NULL;

-- 0ب) الرسائل بين الإدارة والأعضاء في الاتجاهين (طلب المالك 2026-12-06): «واردة» من عضو أو أسرة للإدارة،
-- و«صادرة» من عضو إدارة لعضو أو أسرة. actor_id عضو الإدارة المرسل، وparty_id العضو المرسِل أو المستلم.
-- مصدران جديدان: البلاغات، والأسر المنتجة (إخفاء الأسرة وإظهارها).
ALTER TABLE jdatna.admin_inbox DROP CONSTRAINT IF EXISTS admin_inbox_source_check;
ALTER TABLE jdatna.admin_inbox ADD CONSTRAINT admin_inbox_source_check CHECK (source IN
  ('approvals','support','moderation','security','sms','suggestions','reports','producers'));
ALTER TABLE jdatna.admin_inbox ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'in'
  CHECK (direction IN ('in','out'));
ALTER TABLE jdatna.admin_inbox ADD COLUMN IF NOT EXISTS actor_id uuid REFERENCES jdatna.users(id) ON DELETE SET NULL;
ALTER TABLE jdatna.admin_inbox ADD COLUMN IF NOT EXISTS party_id uuid REFERENCES jdatna.users(id) ON DELETE SET NULL;

-- 1) إشعارات الإدارة في أجراس الأعضاء قبل أول ما سُجّل في الصندوق (ما بعده مسجّل أصلًا).
-- جداول عمل عادية في المخطط (حساب الترحيل في الإنتاج لا يملك صلاحية الجداول المؤقتة)، تُحذف في آخر الترحيل.
CREATE TABLE jdatna.inbox_backfill_old AS
SELECT n.title, n.body, n.url, n.tag, n.created_at, n.read_at, n.user_id,
  CASE
    WHEN n.url LIKE '/admin/support%' THEN 'support'
    WHEN n.url LIKE '/admin/moderation%' THEN 'moderation'
    WHEN n.url LIKE '/admin?tab=security%' THEN 'security'
    WHEN n.url LIKE '/admin/settings%' THEN 'sms'
    WHEN n.url LIKE '/admin?tab=suggestions%' THEN 'suggestions'
    WHEN n.url LIKE '/admin?tab=approvals%' OR n.url LIKE '/admin/approvals%'
      OR n.url LIKE '/admin/producers%' THEN 'approvals'
  END AS source
FROM jdatna.notifications n
JOIN jdatna.users u ON u.id = n.user_id
WHERE u.role IN ('admin', 'staff')
  AND n.url LIKE '/admin%'
  AND n.created_at < COALESCE((SELECT min(created_at) FROM jdatna.admin_inbox), now());
DELETE FROM jdatna.inbox_backfill_old WHERE source IS NULL;

-- 2) تجميع: رسائل المستخدمين والمراقبة بوسمها (التذكرة أو المحادثة)، وغيرها بالنص نفسه في نافذة دقيقتين.
CREATE TABLE jdatna.inbox_backfill_keyed AS
SELECT *,
  CASE WHEN source IN ('support', 'moderation') AND tag IS NOT NULL THEN source || ':' || tag
  ELSE source || ':' || md5(title || '|' || body || '|' || url) || ':' ||
    sum(brk) OVER (PARTITION BY source, title, body, url ORDER BY created_at)
  END AS k
FROM (
  SELECT *,
    CASE WHEN created_at - lag(created_at) OVER (PARTITION BY source, title, body, url ORDER BY created_at)
      <= interval '2 minutes' THEN 0 ELSE 1 END AS brk
  FROM jdatna.inbox_backfill_old
) x;

CREATE TABLE jdatna.inbox_backfill_new AS
SELECT
  (array_agg(source ORDER BY created_at DESC))[1] AS source,
  (array_agg(title ORDER BY created_at DESC))[1] AS title,
  (array_agg(body ORDER BY created_at DESC))[1] AS body,
  (array_agg(url ORDER BY created_at DESC))[1] AS url,
  (array_agg(tag ORDER BY created_at DESC))[1] AS tag,
  min(created_at) AS created_at,
  max(created_at) AS updated_at,
  count(DISTINCT date_trunc('minute', created_at))::int AS repeats,
  min(read_at) AS seen_at,
  (array_agg(user_id ORDER BY read_at) FILTER (WHERE read_at IS NOT NULL))[1] AS seen_by,
  true AS still_open,
  NULL::timestamptz AS handled_at,
  NULL::uuid AS handled_by
FROM jdatna.inbox_backfill_keyed
GROUP BY k;

-- 3) الحالة الفعلية لكل مصدر.
-- رسائل المستخدمين: مفتوحة إن بقيت التذكرة «open»، ومن عالجها آخر من ردّ من الإدارة.
UPDATE jdatna.inbox_backfill_new i SET
  still_open = COALESCE(t.status = 'open', false),
  handled_at = r.created_at,
  handled_by = r.sender_id
FROM jdatna.inbox_backfill_new j
LEFT JOIN jdatna.support_tickets t
  ON t.id::text = substring(j.url FROM 't=([0-9a-fA-F-]{36})')
LEFT JOIN LATERAL (
  SELECT m.created_at, m.sender_id FROM jdatna.support_messages m
  WHERE m.ticket_id = t.id AND m.from_admin ORDER BY m.created_at DESC LIMIT 1
) r ON true
WHERE i.ctid = j.ctid AND i.source = 'support';

-- المراقبة: مفتوحة إن بقيت في المحادثة رسالة مشبوهة بلا قرار، ومن عالجها آخر من قرّر.
UPDATE jdatna.inbox_backfill_new i SET
  still_open = EXISTS (
    SELECT 1 FROM jdatna.message_flags f
    WHERE f.conversation_id::text = substring(i.tag FROM '^moderation-(.*)$') AND f.reviewed_at IS NULL),
  handled_at = (
    SELECT max(f.reviewed_at) FROM jdatna.message_flags f
    WHERE f.conversation_id::text = substring(i.tag FROM '^moderation-(.*)$')),
  handled_by = (
    SELECT f.reviewed_by FROM jdatna.message_flags f
    WHERE f.conversation_id::text = substring(i.tag FROM '^moderation-(.*)$') AND f.reviewed_at IS NOT NULL
    ORDER BY f.reviewed_at DESC LIMIT 1)
WHERE i.source = 'moderation';

-- اعتماد أسرة برابطها: مفتوح إن بقيت الأسرة أو أحد مستنداتها بانتظار القرار.
UPDATE jdatna.inbox_backfill_new i SET
  still_open = EXISTS (
    SELECT 1 FROM jdatna.producer_profiles p
    WHERE p.id::text = substring(i.url FROM 'family=([0-9a-fA-F-]{36})')
      AND (p.status = 'pending' OR EXISTS (
        SELECT 1 FROM jdatna.producer_verifications v WHERE v.producer_id = p.id AND v.decision = 'pending'))),
  handled_by = (
    SELECT v.reviewer_id FROM jdatna.producer_verifications v
    WHERE v.producer_id::text = substring(i.url FROM 'family=([0-9a-fA-F-]{36})') AND v.reviewer_id IS NOT NULL
    ORDER BY v.created_at DESC LIMIT 1)
WHERE i.source = 'approvals' AND i.url LIKE '/admin/producers?family=%';

-- اعتماد مندوب: مفتوح إن بقي مندوب بالاسم المذكور بانتظار الاعتماد، ومن عالجه آخر من راجعه.
UPDATE jdatna.inbox_backfill_new i SET
  still_open = EXISTS (
    SELECT 1 FROM jdatna.courier_profiles c WHERE c.status = 'pending' AND position(c.name IN i.body) > 0),
  handled_at = (
    SELECT max(c.updated_at) FROM jdatna.courier_profiles c
    WHERE c.status <> 'pending' AND c.reviewer_id IS NOT NULL AND position(c.name IN i.body) > 0),
  handled_by = (
    SELECT c.reviewer_id FROM jdatna.courier_profiles c
    WHERE c.status <> 'pending' AND c.reviewer_id IS NOT NULL AND position(c.name IN i.body) > 0
    ORDER BY c.updated_at DESC LIMIT 1)
WHERE i.source = 'approvals' AND i.url LIKE '/admin/approvals%';

-- اعتماد أسرة بلا رابط (قائمة الاعتماد): مفتوح إن بقيت أسرة بالاسم المذكور بانتظار الاعتماد.
UPDATE jdatna.inbox_backfill_new i SET
  still_open = EXISTS (
    SELECT 1 FROM jdatna.producer_profiles p WHERE p.status = 'pending' AND position(p.name IN i.body) > 0)
WHERE i.source = 'approvals' AND i.url LIKE '/admin?tab=approvals%';

-- التقرير الأمني والاقتراحات والرسائل النصية: إشعارات سابقة لا تبقى معلّقة.
UPDATE jdatna.inbox_backfill_new SET still_open = false WHERE source IN ('security', 'suggestions', 'sms');

-- 4) الإدراج. المعالَج: وقته ما عُرف، وإلا وقت الاطلاع أو آخر تكرار. الوسم يبقى للمفتوح فقط ليُعلَّم
-- تلقائيًا عند الرد أو القرار، ولا يُكرَّر وسم مفتوح موجود في الصندوق.
INSERT INTO jdatna.admin_inbox(id, source, perm, title, body, url, tag, repeats, created_at, updated_at,
  seen_at, seen_by, handled_at, handled_by, handled_note, party_id)
SELECT gen_random_uuid(), i.source,
  CASE i.source WHEN 'approvals' THEN 'approvals' WHEN 'support' THEN 'support'
    WHEN 'moderation' THEN 'moderation' WHEN 'sms' THEN '*' END,
  left(i.title, 200), left(i.body, 1000), left(i.url, 500),
  CASE WHEN i.still_open AND i.source IN ('support', 'moderation') THEN i.tag END,
  greatest(i.repeats, 1), i.created_at, i.updated_at,
  CASE WHEN i.still_open THEN i.seen_at ELSE COALESCE(i.seen_at, i.handled_at, i.updated_at) END,
  i.seen_by,
  CASE WHEN i.still_open THEN NULL
    ELSE greatest(COALESCE(i.handled_at, i.seen_at, i.updated_at), i.created_at) END,
  CASE WHEN i.still_open THEN NULL ELSE i.handled_by END,
  CASE WHEN i.still_open THEN '' ELSE 'إشعار سابق نُقل إلى الصندوق' END,
  CASE WHEN i.source = 'support' THEN (SELECT t.user_id FROM jdatna.support_tickets t
    WHERE t.id::text = substring(i.url FROM 't=([0-9a-fA-F-]{36})')) END
FROM jdatna.inbox_backfill_new i
WHERE NOT (i.still_open AND i.tag IS NOT NULL AND i.source IN ('support', 'moderation') AND EXISTS (
  SELECT 1 FROM jdatna.admin_inbox a WHERE a.tag = i.tag AND a.handled_at IS NULL));

-- 5) ردود الإدارة السابقة على «رسائل المستخدمين» (صادرة): كل رد بمن أرسله ولمن، من سجل الرسائل نفسه.
INSERT INTO jdatna.admin_inbox(id, source, perm, direction, title, body, url, created_at, updated_at,
  seen_at, seen_by, handled_at, handled_by, handled_note, actor_id, party_id)
SELECT gen_random_uuid(), 'support', 'support', 'out', left('ردّ على: ' || t.subject, 200), left(m.body, 1000),
  '/admin/support?t=' || t.id, m.created_at, m.created_at, m.created_at, m.sender_id, m.created_at, m.sender_id,
  'أُرسل', m.sender_id, t.user_id
FROM jdatna.support_messages m
JOIN jdatna.support_tickets t ON t.id = m.ticket_id
WHERE m.from_admin;

-- 6) البلاغات السابقة (واردة): الجديد وقيد المراجعة «غير معالَج» بوسمه، والمحلول أو المرفوض بمن راجعه وسببه.
INSERT INTO jdatna.admin_inbox(id, source, perm, title, body, url, tag, created_at, updated_at,
  seen_at, seen_by, handled_at, handled_by, handled_note, party_id)
SELECT gen_random_uuid(), 'reports', 'reports', left('بلاغ من ' || COALESCE(u.name, 'عضو'), 200), left(r.reason, 1000),
  '/admin/reports', CASE WHEN r.status IN ('new','reviewing') THEN 'report-' || r.id END, r.created_at, r.created_at,
  CASE WHEN r.status <> 'new' THEN r.updated_at END, CASE WHEN r.status <> 'new' THEN r.resolved_by END,
  CASE WHEN r.status IN ('resolved','dismissed') THEN greatest(r.updated_at, r.created_at) END,
  CASE WHEN r.status IN ('resolved','dismissed') THEN r.resolved_by END,
  CASE WHEN r.status IN ('resolved','dismissed') THEN left(COALESCE(r.resolution_reason, r.status), 300) ELSE '' END,
  r.reporter_id
FROM jdatna.reports r
LEFT JOIN jdatna.users u ON u.id = r.reporter_id;

DROP TABLE jdatna.inbox_backfill_new, jdatna.inbox_backfill_keyed, jdatna.inbox_backfill_old;
