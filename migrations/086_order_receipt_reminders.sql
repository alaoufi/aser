-- تذكير يومي بتأكيد الاستلام والتقييم (قرار المالك 2026-11-30): وقت آخر تذكير أُرسل لكل طرف،
-- فلا يتكرر أكثر من مرة في اليوم. جدول جانبي، لا أعمدة على order_requests (قاعدة المشروع).
ALTER TABLE jdatna.order_receipts ADD COLUMN IF NOT EXISTS reminded_at timestamptz;
