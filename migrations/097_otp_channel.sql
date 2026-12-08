-- رمز واتساب بحدود أشد (قرار المالك 2026-12-08): 4 أرقام، و3 محاولات خاطئة للرمز ثم يُلغى. تُحفظ قناة الرمز
-- مع التحدي فيطبَّق حدها عند التحقق.
ALTER TABLE jdatna.otp_challenges ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'sms';
ALTER TABLE jdatna.otp_challenges DROP CONSTRAINT IF EXISTS otp_challenges_channel_check;
ALTER TABLE jdatna.otp_challenges ADD CONSTRAINT otp_challenges_channel_check CHECK (channel IN ('sms', 'whatsapp'));
