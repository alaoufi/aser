-- موقع العميل المحفوظ للتوصيل (قرار المالك 2026-12-13): المنطقة من المدينة، والحي، ونقطة على الخريطة.
-- جدول جديد فقط، لا يغيّر أي جدول قائم. صف واحد لكل عضو، يُحذف مع حذف الحساب (purgeAccount).
BEGIN;
CREATE TABLE IF NOT EXISTS jdatna.member_locations (
  user_id uuid PRIMARY KEY REFERENCES jdatna.users(id) ON DELETE CASCADE,
  city_id text NOT NULL REFERENCES jdatna.cities(id),
  district text NOT NULL DEFAULT '' CHECK (length(district) <= 80),
  lat double precision NOT NULL CHECK (lat BETWEEN 15 AND 33),
  lng double precision NOT NULL CHECK (lng BETWEEN 33 AND 57),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
