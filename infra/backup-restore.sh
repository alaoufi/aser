#!/usr/bin/env bash
# استعادة نسخة احتياطية كاملة لأكلات جدتنا (قرار المالك 2026-11-21: أمر جاهز، ونسخة قبل الاستعادة).
# الاستخدام (على الخادم، root):  bash /opt/jdatna/infra/backup-restore.sh jdatna-20261121T020000Z.tar.gpg
# الأمر الجاهز لكل نسخة في: الإدارة ← التقارير ← النسخ الاحتياطية.
#
# أو من ملف في أي مكان (مثل نسخة نزّلها المالك ثم أعادها للخادم):  backup-restore.sh /root/jdatna-….tar.gpg
# خيار ‎--with-private-files يعيد أيضًا ملفات التخزين الخاص الناقصة (المستندات) دون الكتابة فوق الموجود.
#
# ما يفعله بالترتيب، ويتوقف عند أول خطأ دون أي تغيير:
#   0. تجربة استعادة كاملة في قاعدة معزولة أولًا (backup-drill.sh، تحسين 2026-12-15): لا يُلمس الموقع
#      إلا بعد ثبوت أن النسخة تُستعاد كاملة ومطابقة لبيانها. تُتخطى بـ SKIP_DRILL=1.
#   1. يتحقق من اسم الملف وسلامته (sha256) ويعرض تاريخه بتوقيت الرياض.
#   2. يطلب كتابة «استعادة» للتأكيد.
#   3. يأخذ نسخة كاملة من الوضع الحالي أولًا (للتراجع) ويتأكد من وجودها.
#   4. يفك النسخة المختارة في مجلد مؤقت داخل /srv/jdatna/data ويتحقق من ملف قاعدة البيانات.
#   5. يستعيد قاعدة البيانات في معاملة واحدة (--single-transaction): أي خطأ يُرجع كل شيء كما كان.
#   6. يعيد الصور والمستندات العامة الناقصة (uploads) دون حذف الأحدث منها ودون الكتابة فوقها.
#   7. يطابق عدد صفوف الجداول الأساسية بعد الاستعادة مع بيان النسخة (MANIFEST.txt) إن وُجد.
# لا يستعيد الإعدادات والمفاتيح (runtime.env)، ولا التخزين الخاص إلا بالخيار ‎--with-private-files.
# لا يلمس أي موقع آخر: حاوية jdatna-db ومجلدات /srv/jdatna و/var/backups/jdatna فقط.
set -euo pipefail
umask 077
private=false
if [[ "${1:-}" == --with-private-files ]]; then private=true; shift; fi
if [[ "${2:-}" == --with-private-files ]]; then private=true; fi
arg=${1:?usage: backup-restore.sh [--with-private-files] jdatna-YYYYMMDDTHHMMSSZ.tar.gpg|/path/to/file}
name=$(basename "$arg")
BACKUPS=${BACKUPS_DIR:-/var/backups/jdatna}
DATA=${DATA_DIR:-/srv/jdatna/data}
DB=${DB_EXEC:-docker exec -i jdatna-db}
SAFETY=${SAFETY_CMD:-systemctl start jdatna-backup.service}
KEY=${BACKUP_KEY:-/etc/jdatna/secrets/backup-key}
export GNUPGHOME=${GNUPGHOME:-/etc/jdatna/gnupg}

[[ "$name" =~ ^jdatna-([0-9]{8})T([0-9]{6})Z\.tar\.gpg$ ]] \
  || { echo "NOT OK: use a full backup file name like jdatna-20261121T020000Z.tar.gpg"; exit 2; }
if [[ "$arg" == */* ]]; then file=$(readlink -f "$arg"); else file=$BACKUPS/$name; fi
[[ -f "$file" ]] || { echo "NOT OK: $file not found"; exit 2; }
if [[ -f "$file.sha256" ]]; then
  [[ "$(cut -d' ' -f1 "$file.sha256")" == "$(sha256sum "$file" | cut -d' ' -f1)" ]] \
    || { echo "NOT OK: $name is damaged (sha256)"; exit 2; }
else
  # ملف أُعيد من جهاز المالك بلا ‎.sha256: تُعرض البصمة ليطابقها بالمسجّلة في الإدارة.
  echo "sha256: $(sha256sum "$file" | cut -d' ' -f1)"
  read -r -p "Does it match the fingerprint in the admin report? (yes/no) > " same
  [[ "$same" == yes ]] || { echo "Cancelled. Nothing was changed."; exit 1; }
fi
here=$(dirname "$(readlink -f "$0")")
if [[ "${SKIP_DRILL:-0}" != 1 ]]; then
  echo "0/4 Test restore in an isolated database first (the live site is not touched)…"
  DRILL_DIR=${DRILL_DIR:-$DATA} bash "$here/backup-drill.sh" "$file" "$KEY" \
    || { echo "NOT OK: the test restore failed, so the live site was not touched."; exit 6; }
fi
d=${BASH_REMATCH[1]} t=${BASH_REMATCH[2]}
taken=$(TZ=Asia/Riyadh date -d "${d:0:4}-${d:4:2}-${d:6:2}T${t:0:2}:${t:2:2}:${t:4:2}Z" '+%Y-%m-%d %H:%M')
echo "Backup: $name"
echo "Taken:  $taken (Riyadh time), size $(du -h "$file" | cut -f1)"
echo "This replaces ALL current site data (accounts, orders, messages, products) with the data in this backup."
echo "Anything added after $taken will be removed from the site (it stays in the safety backup taken now)."
read -r -p "To continue type: استعادة  > " answer
[[ "$answer" == "استعادة" ]] || { echo "Cancelled. Nothing was changed."; exit 1; }

before=$(ls -1 "$BACKUPS"/jdatna-[0-9]*.tar.gpg 2>/dev/null | sort | tail -1 || true)
echo "1/4 Safety backup of the current data…"
$SAFETY
safety=$(ls -1 "$BACKUPS"/jdatna-[0-9]*.tar.gpg 2>/dev/null | sort | tail -1 || true)
[[ -n "$safety" && "$safety" != "$before" ]] || { echo "NOT OK: the safety backup was not created. Nothing was restored."; exit 3; }
echo "    Safety backup: $(basename "$safety")"

stage=$(mktemp -d "$DATA/restore-stage.XXXXXX")
trap 'rm -rf -- "$stage"' EXIT
echo "2/4 Opening the backup…"
gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$KEY" --decrypt "$file" \
  | tar -x -C "$stage" -f - --wildcards database.dump MANIFEST.txt 'uploads*' 'object-storage*' 2>/dev/null \
  || gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$KEY" --decrypt "$file" \
       | tar -x -C "$stage" -f - database.dump
[[ -s "$stage/database.dump" ]] || { echo "NOT OK: no database in this backup. Nothing was restored."; exit 4; }
$DB pg_restore --list < "$stage/database.dump" > /dev/null \
  || { echo "NOT OK: the database file in this backup cannot be read. Nothing was restored."; exit 4; }
want() { [[ -f "$stage/MANIFEST.txt" ]] && sed -n "s/^$1=//p" "$stage/MANIFEST.txt" | tail -1; }
if [[ -f "$stage/MANIFEST.txt" ]]; then
  [[ "$(sha256sum "$stage/database.dump" | cut -d' ' -f1)" == "$(want database_sha256)" ]] \
    || { echo "NOT OK: the database file does not match the backup manifest. Nothing was restored."; exit 4; }
fi

echo "3/4 Restoring the database (one transaction: any error changes nothing)…"
$DB pg_restore --exit-on-error --single-transaction --clean --if-exists -U jdatna_admin -d jdatna \
  < "$stage/database.dump" \
  || { echo "NOT OK: the database restore failed and was rolled back; the site data is unchanged."; exit 5; }

echo "4/4 Restoring missing public photos and files…"
if [[ -d "$stage/uploads" ]]; then
  mkdir -p "$DATA/uploads"
  cp -a --update=none "$stage/uploads/." "$DATA/uploads/" 2>/dev/null || cp -a -n "$stage/uploads/." "$DATA/uploads/"
fi
if $private && [[ -d "$stage/object-storage" ]]; then
  echo "    and missing private files (documents)…"
  paused=0
  if [[ "$(docker inspect -f '{{.State.Running}}' jdatna-storage 2>/dev/null || true)" == true ]]; then
    docker pause jdatna-storage >/dev/null && paused=1
  fi
  mkdir -p "$DATA/object-storage"
  cp -a --update=none "$stage/object-storage/." "$DATA/object-storage/" 2>/dev/null \
    || cp -a -n "$stage/object-storage/." "$DATA/object-storage/" || true
  [[ "$paused" == 0 ]] || docker unpause jdatna-storage >/dev/null
fi

if [[ -f "$stage/MANIFEST.txt" ]]; then
  echo "Checking the restored data against the backup manifest…"
  for t in users producer_profiles products order_requests conversations messages ratings schema_migrations; do
    exp=$(want "rows.$t" || true)
    [[ -n "$exp" ]] || continue
    got=$(echo "SELECT count(*) FROM jdatna.$t" | $DB psql -X -At -U jdatna_admin -d jdatna 2>/dev/null || echo "?")
    if [[ "$got" == "$exp" ]]; then echo "    ✓ $t: $got"; else echo "    ✗ $t: $got (backup had $exp)"; fi
  done
fi

applied=$(echo "SELECT count(*) FROM jdatna.schema_migrations" | $DB psql -X -At -U jdatna_admin -d jdatna 2>/dev/null || echo "?")
echo "DONE. The site now has the data from $taken (Riyadh time). Database migrations in it: $applied."
echo "If this backup is older than the latest site version, run «نشر مع ترحيلات» (deploy-migrate) from GitHub."
echo "To undo: bash $0 $(basename "$safety")"
