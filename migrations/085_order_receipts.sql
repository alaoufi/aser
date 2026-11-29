-- تأكيد الاستلام بعد اتفاق الطلب (قرار المالك 2026-11-29): بعد «موافقة وإتمام» الطلب في المحادثة
-- يُسأل العميل والأسرة في كل دخول «هل تم إنجاز الطلب؟» (تم / لم يتم) مدة 3 أيام، و«تم» يفتح التقييم.
-- جدول جانبي: لا أعمدة جديدة على order_requests (قاعدة المشروع).
CREATE TABLE IF NOT EXISTS jdatna.order_receipts (
  order_id uuid NOT NULL REFERENCES jdatna.order_requests(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES jdatna.users(id) ON DELETE CASCADE,
  confirmed_at timestamptz,
  not_yet_count integer NOT NULL DEFAULT 0,
  not_yet_at timestamptz,
  PRIMARY KEY (order_id, user_id)
);
