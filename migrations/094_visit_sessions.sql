-- «مصادر الزوار والمناطق» (9.18.4.8، طلب المالك 2026-12-06 بعد إعلان تيك توك): لكل زيارة مصدرها
-- ومنطقتها وجهازها وتفاعلها ورحلة التسجيل، لمعرفة الحقيقي من المشكوك فيه والمناطق التي يُركَّز عليها.
-- لا يُحفظ عنوان IP: تُستخرج منه الدولة والمنطقة والمدينة ونوع الشبكة على الخادم ثم يُترك.

CREATE TABLE IF NOT EXISTS jdatna.visit_sessions (
  id uuid PRIMARY KEY,
  -- بصمة مشفّرة للزائر (IP والمتصفح، أو الحساب) لعدّ المختلفين والمتكرر، ولا تُرجع لعنوان.
  visitor text NOT NULL CHECK (char_length(visitor) <= 64),
  user_id uuid REFERENCES jdatna.users(id) ON DELETE SET NULL,
  day date NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  -- المصدر: tiktok, snapchat, instagram, facebook, x, google, bing, whatsapp, telegram, youtube, other, direct.
  source text NOT NULL CHECK (char_length(source) <= 30),
  campaign text CHECK (char_length(campaign) <= 100),
  paid boolean NOT NULL DEFAULT false,
  referrer_host text CHECK (char_length(referrer_host) <= 100),
  landing text NOT NULL DEFAULT '/' CHECK (char_length(landing) <= 200),
  in_app text CHECK (char_length(in_app) <= 20),
  device text NOT NULL DEFAULT 'other' CHECK (device IN ('mobile','tablet','desktop','other')),
  os text NOT NULL DEFAULT 'other' CHECK (char_length(os) <= 20),
  country text CHECK (char_length(country) <= 2),
  region text CHECK (char_length(region) <= 60),
  city text CHECK (char_length(city) <= 80),
  -- نوع الشبكة من رقم الشبكة (ASN): mobile (شركة اتصالات)، isp (إنترنت منزلي)، hosting (مركز بيانات)، unknown.
  network text NOT NULL DEFAULT 'unknown' CHECK (network IN ('mobile','isp','hosting','unknown')),
  network_name text CHECK (char_length(network_name) <= 100),
  -- علامات آلية: متصفح آلي معلن (webdriver)، أو اسم برنامج فهرسة في المتصفح.
  automated boolean NOT NULL DEFAULT false,
  pages int NOT NULL DEFAULT 1 CHECK (pages BETWEEN 0 AND 10000),
  active_seconds int NOT NULL DEFAULT 0 CHECK (active_seconds BETWEEN 0 AND 86400),
  interactions int NOT NULL DEFAULT 0 CHECK (interactions BETWEEN 0 AND 100000),
  -- رحلة التسجيل: فتح نموذج الحساب الجديد، طلب الرمز، تعذر الإرسال، تأكيد الجوال وإتمام التسجيل.
  signup_opened_at timestamptz,
  otp_requested_at timestamptz,
  otp_failed_at timestamptz,
  otp_error text CHECK (char_length(otp_error) <= 120),
  registered_at timestamptz
);
CREATE INDEX IF NOT EXISTS visit_sessions_day ON jdatna.visit_sessions(day DESC);
CREATE INDEX IF NOT EXISTS visit_sessions_visitor_day ON jdatna.visit_sessions(visitor, day);

-- نطاقات عناوين السعودية بمنطقتها ومدينتها (من DB-IP «IP to City Lite»، ترخيص CC BY 4.0)، تُحدَّث شهريًا من
-- التطبيق نفسه. الملف الكامل كبير على ذاكرة التطبيق، فيُحفظ هنا ما يخص السعودية فقط.
CREATE TABLE IF NOT EXISTS jdatna.geo_sa_ranges (
  ip_from inet NOT NULL,
  ip_to inet NOT NULL,
  region text NOT NULL DEFAULT '' CHECK (char_length(region) <= 60),
  city text NOT NULL DEFAULT '' CHECK (char_length(city) <= 80)
);
CREATE INDEX IF NOT EXISTS geo_sa_ranges_from ON jdatna.geo_sa_ranges(ip_from);

-- صلاحية القسم الجديد، ويأخذها تلقائيًا من يملك «المشاهدات والزوار».
ALTER TABLE jdatna.users DROP CONSTRAINT IF EXISTS users_permissions_known;
ALTER TABLE jdatna.users ADD CONSTRAINT users_permissions_known CHECK (
  permissions <@ ARRAY['views','ads','security','backups','activity','approvals','producers','orders',
    'contracts','reports','deleted-chats','suggestions','products','categories','product-fields',
    'locations','coverage','template','texts','app','menu-layout','integrations','verification','review',
    'invites','certificates','dialect','settings','support','moderation','traffic']::text[]
);
UPDATE jdatna.users SET permissions = array_append(permissions, 'traffic')
WHERE 'views' = ANY(permissions) AND NOT 'traffic' = ANY(permissions);
