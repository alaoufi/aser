-- حذف طلبات حسابات مراجعة المتجر التجريبية ومتعلقاتها (طلب المالك 2026-12-18):
-- «حذف هذا الطلب لأنه كان تجريبيًا، وحذف كل متعلقاته من أرقام وارتباطات، لتبقى الطلبات 4 طلبات منفذة».
-- النطاق باختيار المالك: الطلب ومتعلقاته فقط. حسابا المراجعة («مراجع المتجر» و«أسرة المراجعة») وطبقها
-- باقية لمراجعة آبل وقوقل. لا يمس أي طلب أو محادثة لأسرة حقيقية: الشرط أسرة «review_only» فقط.
-- بلا جداول مؤقتة (حساب التطبيق في الإنتاج لا يملك إنشاءها). النسخة اليومية قبل النشر نقطة الرجوع للبيانات.
BEGIN;

-- الإشعارات وصندوق الإدارة المرتبطة بالطلب أو بمحادثته (الوسم أو الرابط يحمل معرّفه).
DELETE FROM jdatna.notifications n
WHERE EXISTS (
  SELECT 1 FROM (
    SELECT o.id::text AS id FROM jdatna.order_requests o
      JOIN jdatna.producer_profiles p ON p.id = o.producer_id WHERE p.review_only
    UNION ALL
    SELECT c.id::text FROM jdatna.conversations c
      JOIN jdatna.producer_profiles p ON p.id = c.producer_id WHERE p.review_only
  ) r
  WHERE coalesce(n.tag, '') LIKE '%' || r.id || '%' OR coalesce(n.url, '') LIKE '%' || r.id || '%'
);
DELETE FROM jdatna.admin_inbox a
WHERE EXISTS (
  SELECT 1 FROM (
    SELECT o.id::text AS id FROM jdatna.order_requests o
      JOIN jdatna.producer_profiles p ON p.id = o.producer_id WHERE p.review_only
    UNION ALL
    SELECT c.id::text FROM jdatna.conversations c
      JOIN jdatna.producer_profiles p ON p.id = c.producer_id WHERE p.review_only
  ) r
  WHERE coalesce(a.tag, '') LIKE '%' || r.id || '%' OR coalesce(a.url, '') LIKE '%' || r.id || '%'
);

-- تقييمات الطلب (لا مفتاح أجنبي يحذفها مع الطلب).
DELETE FROM jdatna.ratings
WHERE order_id IN (
  SELECT o.id FROM jdatna.order_requests o
    JOIN jdatna.producer_profiles p ON p.id = o.producer_id WHERE p.review_only
);

-- الطلب نفسه؛ التنفيذ والمندوب والاستلام وبطاقات الطلب في المحادثة تُحذف معه (ON DELETE CASCADE).
DELETE FROM jdatna.order_requests o
USING jdatna.producer_profiles p
WHERE p.id = o.producer_id AND p.review_only;

-- محادثة الطلب: الرسائل وملحقاتها، ثم المحادثة.
DELETE FROM jdatna.conversation_deletions d
USING jdatna.conversations c, jdatna.producer_profiles p
WHERE d.conversation_id = c.id AND p.id = c.producer_id AND p.review_only;
DELETE FROM jdatna.messages m
USING jdatna.conversations c, jdatna.producer_profiles p
WHERE m.conversation_id = c.id AND p.id = c.producer_id AND p.review_only;
DELETE FROM jdatna.conversations c
USING jdatna.producer_profiles p
WHERE p.id = c.producer_id AND p.review_only;

COMMIT;
