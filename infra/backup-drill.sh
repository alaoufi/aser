#!/usr/bin/env bash
# تجربة استعادة نسخة احتياطية كاملة دون لمس الموقع (طلب المالك 2026-12-15).
#
# الاستخدام (على الخادم أو أي جهاز لينكس فيه gpg وtar وdocker أو PostgreSQL):
#   bash backup-drill.sh /path/jdatna-YYYYMMDDTHHMMSSZ.tar.gpg [/path/backup-key]
# المفتاح افتراضيًا /etc/jdatna/secrets/backup-key (على الخادم). على جهازك: مسار نسختك من المفتاح.
#
# ما يفعله، ويتوقف عند أول خطأ:
#   1. يتحقق من بصمة الملف (sha256) إن وُجد بجانبه ملف ‎.sha256، ومن المساحة الفارغة.
#   2. يفك التشفير ويفرد الملف تدفقًا (بلا نسخة وسيطة كاملة في الذاكرة) في مجلد مؤقت.
#   3. يشغّل قاعدة PostgreSQL مؤقتة معزولة (حاوية docker بلا منافذ، أو initdb محلي على منفذ عشوائي)،
#      ويستعيد فيها قاعدة البيانات بالتوازي (pg_restore -j)، فتصلح للنسخ الكبيرة.
#   4. يطابق عدد صفوف الجداول الأساسية وعدد ملفات الصور والمستندات مع بيان النسخة (MANIFEST.txt)،
#      ويتحقق من أن الكود يُفرد وأن إصداره مسجّل.
#   5. يطبع تقريرًا «DRILL PASSED» أو «DRILL FAILED»، ويحذف كل ما أنشأه.
# لا يلمس jdatna-db ولا مجلدات الموقع الحية ولا أي موقع آخر.
set -euo pipefail
umask 077
file=${1:?usage: backup-drill.sh /path/jdatna-YYYYMMDDTHHMMSSZ.tar.gpg [/path/backup-key]}
key=${2:-/etc/jdatna/secrets/backup-key}
image=${DRILL_IMAGE:-postgres@sha256:0cefaabd882e42bcb2a2f3dc56d3ce4770560ba62fd7f197f1a2e008fd5731ab}
jobs=${DRILL_JOBS:-$(nproc 2>/dev/null || echo 2)}
work_root=${DRILL_DIR:-$(dirname "$(readlink -f "$file")")}

fail() { echo "DRILL FAILED: $*"; exit 1; }
[[ -f "$file" ]] || fail "file not found: $file"
[[ -r "$key" ]] || fail "key not readable: $key"
name=$(basename "$file")
[[ "$name" =~ ^jdatna-[0-9]{8}T[0-9]{6}Z\.tar\.gpg$ ]] || fail "use a full backup file (jdatna-YYYYMMDDTHHMMSSZ.tar.gpg)"
started=$(date +%s)

echo "1/5 Checking the file…"
size=$(stat -c %s "$file")
if [[ -f "$file.sha256" ]]; then
  expected=$(cut -d' ' -f1 "$file.sha256")
  actual=$(sha256sum "$file" | cut -d' ' -f1)
  [[ "$expected" == "$actual" ]] || fail "sha256 mismatch: the file is damaged"
  echo "    sha256 OK"
else
  echo "    no .sha256 beside the file: compare this with the admin report: $(sha256sum "$file" | cut -d' ' -f1)"
fi
free=$(df -B1 --output=avail "$work_root" | tail -1 | tr -d ' ')
# المفرود قرابة حجم الملف، والقاعدة المستعادة قد تبلغ ضعفه.
(( free > size * 3 )) || fail "not enough free space in $work_root (need about $((size * 3 / 1024 / 1024)) MB, have $((free / 1024 / 1024)) MB). Set DRILL_DIR to a bigger disk."

work=$(mktemp -d "$work_root/jdatna-drill.XXXXXX")
container="" pgdata="" pgport="" sock=""
PGRUN=()
cleanup() {
  [[ -z "$container" ]] || docker rm -f "$container" >/dev/null 2>&1 || true
  [[ -z "$pgdata" ]] || "${PGRUN[@]}" "$PGBIN/pg_ctl" -D "$pgdata" -m immediate stop >/dev/null 2>&1 || true
  rm -rf -- "$work"
  [[ -z "$sock" ]] || rm -rf -- "$sock"
}
trap cleanup EXIT

echo "2/5 Decrypting and unpacking (streamed)…"
mkdir "$work/x"
gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$key" --decrypt "$file" \
  | tar -x -C "$work/x" -f - || fail "cannot decrypt or unpack (wrong key or damaged file)"
[[ -s "$work/x/database.dump" ]] || fail "no database in this backup"
manifest="$work/x/MANIFEST.txt"
want() { [[ -f "$manifest" ]] && sed -n "s/^$1=//p" "$manifest" | tail -1; }
if [[ -f "$manifest" ]]; then
  [[ "$(sha256sum "$work/x/database.dump" | cut -d' ' -f1)" == "$(want database_sha256)" ]] \
    || fail "database file does not match the manifest"
  echo "    manifest found (created $(want created)), database checksum OK"
else
  echo "    older backup without MANIFEST.txt: counts are reported, not compared"
fi

echo "3/5 Starting an isolated temporary database…"
psql_q() { "$@" -X -At -v ON_ERROR_STOP=1; }
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  container="jdatna-drill-$$"
  docker run -d --name "$container" --network none -e POSTGRES_USER=jdatna_admin \
    -e POSTGRES_PASSWORD=drill -e POSTGRES_DB=jdatna "$image" >/dev/null
  for _ in $(seq 60); do docker exec "$container" pg_isready -U jdatna_admin -d jdatna >/dev/null 2>&1 && break; sleep 1; done
  docker exec "$container" pg_isready -U jdatna_admin -d jdatna >/dev/null || fail "temporary database did not start"
  docker cp "$work/x/database.dump" "$container:/tmp/database.dump"
  restore() { docker exec "$container" pg_restore -U jdatna_admin -d jdatna -j "$jobs" --no-owner --no-acl --exit-on-error /tmp/database.dump; }
  sql() { psql_q docker exec -i "$container" psql -U jdatna_admin -d jdatna "$@"; }
else
  PGBIN=${PGBIN:-$(dirname "$(ls -1d /usr/lib/postgresql/*/bin/initdb 2>/dev/null | sort -V | tail -1)")}
  [[ -x "$PGBIN/initdb" ]] || fail "need docker or PostgreSQL (initdb) to run the drill"
  pgport=$((20000 + RANDOM % 20000))
  # مسار المقبس قصير (حد نظام التشغيل 107 حرفًا)، والقاعدة المؤقتة بجانبه حيث يصل مستخدم postgres دائمًا.
  sock=$(mktemp -d /tmp/jdrill.XXXXXX)
  pgdata="$sock/pg"
  # PostgreSQL لا يعمل بصلاحية root: يُشغَّل بمستخدم postgres إن وُجد.
  as=()
  if [[ $EUID -eq 0 ]]; then
    id postgres >/dev/null 2>&1 || fail "run the drill as a normal user, or install docker"
    as=(runuser -u postgres --)
    chown postgres "$sock"
  fi
  PGRUN=("${as[@]}")
  "${as[@]}" "$PGBIN/initdb" -D "$pgdata" -U jdatna_admin --auth=trust >/dev/null
  "${as[@]}" "$PGBIN/pg_ctl" -D "$pgdata" -o "-p $pgport -k $sock -c listen_addresses=''" -w start >/dev/null || fail "temporary database did not start"
  "${as[@]}" "$PGBIN/createdb" -h "$sock" -p "$pgport" -U jdatna_admin jdatna
  restore() {
    # بالتوازي إن وصل مستخدم postgres للملف، وإلا تدفقًا (عملية واحدة) دون نسخه.
    if "${as[@]}" test -r "$work/x/database.dump"; then
      "${as[@]}" "$PGBIN/pg_restore" -h "$sock" -p "$pgport" -U jdatna_admin -d jdatna -j "$jobs" --no-owner --no-acl --exit-on-error "$work/x/database.dump"
    else
      "${as[@]}" "$PGBIN/pg_restore" -h "$sock" -p "$pgport" -U jdatna_admin -d jdatna --no-owner --no-acl --exit-on-error < "$work/x/database.dump"
    fi
  }
  sql() { psql_q "${as[@]}" "$PGBIN/psql" -h "$sock" -p "$pgport" -U jdatna_admin -d jdatna "$@"; }
fi

echo "4/5 Restoring the database ($jobs parallel jobs)…"
restore || fail "the database could not be restored"

echo "5/5 Comparing with the manifest…"
problems=0
for t in users producer_profiles products order_requests conversations messages ratings schema_migrations; do
  got=$(sql -c "SELECT count(*) FROM jdatna.$t" 2>/dev/null || echo missing)
  exp=$(want "rows.$t" || true)
  if [[ -n "$exp" && "$got" != "$exp" ]]; then
    echo "    ✗ $t: $got rows, expected $exp"; problems=$((problems + 1))
  else
    echo "    ✓ $t: $got rows"
  fi
done
for media in uploads object-storage; do
  [[ -d "$work/x/$media" ]] || continue
  got=$(find "$work/x/$media" -type f | wc -l)
  exp=$(want "files.$media" || true)
  if [[ -n "$exp" && "$got" != "$exp" ]]; then
    echo "    ✗ $media: $got files, expected $exp"; problems=$((problems + 1))
  else
    echo "    ✓ $media: $got files"
  fi
done
if [[ -f "$work/x/code.tar" ]]; then
  mkdir "$work/code"
  tar -x -C "$work/code" -f "$work/x/code.tar" || fail "the code archive cannot be unpacked"
  [[ -f "$work/code/package.json" ]] || { echo "    ✗ code: package.json missing"; problems=$((problems + 1)); }
  echo "    ✓ code: version $(cat "$work/x/code-version.txt" 2>/dev/null || echo unknown)"
else
  echo "    · code: not in this backup (older format); the code is also in GitHub"
fi
(( problems == 0 )) || fail "$problems mismatch(es) above"
echo "DRILL PASSED: $name restores fully ($(du -h "$file" | cut -f1), $(( $(date +%s) - started ))s). Nothing on the live site was touched."
