#!/usr/bin/env bash
# رمز التحقق عبر واتساب لأكلات جدتنا (WhatsApp Cloud API): يحفظ مفتاح مستخدم النظام otp-jdtna في
# /etc/jdatna/runtime.env بعد التحقق منه عند Meta. يشغّله المالك على الخادم:
#   bash whatsapp-setup.sh <PHONE_NUMBER_ID> [966XXXXXXXXX]
# يطلب المفتاح (WHATSAPP_TOKEN) مخفيًا، فلا يظهر على الشاشة ولا في سجل الأوامر ولا في المحادثة.
# الخطوات:
#   1. يسأل Meta عن رقم المرسل بالمفتاح: يجب أن يكون رقم أكلات جدتنا +966500785596.
#   2. إن أُعطي جوال للتجربة: يرسل له رمزًا تجريبيًا بقالب otp_login ويطبع الرمز للمقارنة.
#   3. يحفظ WHATSAPP_TOKEN وWHATSAPP_PHONE_NUMBER_ID وWHATSAPP_TEMPLATE (تُستبدل أسطر WHATSAPP_ القديمة فقط).
# لا يطبع المفتاح أبدًا، ولا يلمس أي موقع آخر. بعده: نشر (أو إعادة إنشاء الحاوية)، ثم التفعيل من
# «الإعدادات ← الرسائل النصية ← رمز التحقق عبر واتساب».
set -euo pipefail
PHONE_ID=${1:?usage: whatsapp-setup.sh <PHONE_NUMBER_ID> [test phone 966XXXXXXXXX]}
TEST_TO=${2:-}
EXPECTED=966500785596
VERSION=v23.0
ENV_FILE=/etc/jdatna/runtime.env

[[ "$PHONE_ID" =~ ^[0-9]{5,30}$ ]] || { echo "NOT OK: PHONE_NUMBER_ID must be digits"; exit 2; }
[[ -z "$TEST_TO" || "$TEST_TO" =~ ^[1-9][0-9]{7,14}$ ]] || { echo "NOT OK: test phone like 9665XXXXXXXX (no +)"; exit 2; }
[[ -f "$ENV_FILE" ]] || { echo "NOT OK: $ENV_FILE not found"; exit 2; }
read -r -s -p "WhatsApp token (otp-jdtna, hidden): " TOKEN; echo
[[ ${#TOKEN} -ge 50 && "$TOKEN" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "NOT OK: token looks wrong"; exit 2; }

# المفتاح يمر في ترويسة من stdin (curl -H @-)، فلا يظهر في قائمة العمليات.
auth() { printf 'Authorization: Bearer %s\n' "$TOKEN"; }
info=$(auth | curl -sS --max-time 20 -H @- \
  "https://graph.facebook.com/$VERSION/$PHONE_ID?fields=display_phone_number,verified_name,quality_rating" || true)
number=$(printf '%s' "$info" | grep -o '"display_phone_number":"[^"]*"' | cut -d'"' -f4 | tr -cd '0-9')
name=$(printf '%s' "$info" | grep -o '"verified_name":"[^"]*"' | cut -d'"' -f4)
if [[ "$number" != "$EXPECTED" ]]; then
  echo "NOT OK: Meta did not confirm the sender number (got: ${number:-nothing}). Nothing was saved."
  printf '%s\n' "$info" | grep -o '"message":"[^"]*"' | head -1
  exit 4
fi
echo "Meta confirmed sender +$number (${name:-no display name yet})"

if [[ -n "$TEST_TO" ]]; then
  code=$(shuf -i 100000-999999 -n 1)
  body=$(printf '{"messaging_product":"whatsapp","to":"%s","type":"template","template":{"name":"otp_login","language":{"code":"ar"},"components":[{"type":"body","parameters":[{"type":"text","text":"%s"}]},{"type":"button","sub_type":"url","index":"0","parameters":[{"type":"text","text":"%s"}]}]}}' "$TEST_TO" "$code" "$code")
  sent=$(auth | curl -sS --max-time 20 -H @- -H 'Content-Type: application/json' \
    -d "$body" "https://graph.facebook.com/$VERSION/$PHONE_ID/messages" || true)
  if printf '%s' "$sent" | grep -q '"messages"'; then
    echo "Test code $code sent to +$TEST_TO. Check WhatsApp."
  else
    echo "NOT OK: test message failed. Nothing was saved."
    printf '%s\n' "$sent" | grep -o '"message":"[^"]*"\|"code":[0-9]*' | head -3
    exit 5
  fi
fi

tmp=$(mktemp /etc/jdatna/.runtime.env.XXXXXX)
grep -v '^WHATSAPP_' "$ENV_FILE" > "$tmp" || true
{
  printf 'WHATSAPP_TOKEN=%s\n' "$TOKEN"
  echo "WHATSAPP_PHONE_NUMBER_ID=$PHONE_ID"
  echo "WHATSAPP_TEMPLATE=otp_login"
} >> "$tmp"
# الكتابة فوق الملف نفسه تُبقي صاحبه وصلاحياته كما هي.
cat "$tmp" > "$ENV_FILE"
rm -f "$tmp"
unset TOKEN
echo "Saved: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE in $ENV_FILE."
echo "DONE. Next: deploy (or recreate the app container), then enable it in Settings."
