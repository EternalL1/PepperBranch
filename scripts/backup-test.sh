#!/usr/bin/env bash
# The check in .github/workflows/backup-test.yml. Needs a local Supabase running ("supabase start"), which it wipes.
set -euo pipefail
eval "$(supabase status -o env 2>/dev/null | grep -E '^[A-Z0-9_]+=')"
case "$DB_URL" in *@127.0.0.1:* | *@localhost:*) ;; *) echo "Only for a local Supabase."; exit 1 ;; esac
export DB_URL FILES_URL="$API_URL/storage/v1/s3" FILES_REGION=${S3_PROTOCOL_REGION:-local}
export FILES_KEY_ID=$S3_PROTOCOL_ACCESS_KEY_ID FILES_SECRET=$S3_PROTOCOL_ACCESS_KEY_SECRET
# The backup goes to a second bucket in the same place.
export BACKUP_URL=$FILES_URL BACKUP_REGION=$FILES_REGION BACKUP_KEY_ID=$FILES_KEY_ID BACKUP_SECRET=$FILES_SECRET BACKUP_BUCKET=vdocs-backup
export AWS_ACCESS_KEY_ID=$FILES_KEY_ID AWS_SECRET_ACCESS_KEY=$FILES_SECRET AWS_DEFAULT_REGION=$FILES_REGION
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
s3() { aws --endpoint-url "$FILES_URL" "$@"; }
sql() { psql "$DB_URL" -X -q -At -v ON_ERROR_STOP=1 "$@"; }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
key=${PUBLISHABLE_KEY:-$ANON_KEY}
word=application/vnd.openxmlformats-officedocument.wordprocessingml.document
pass() { echo "ok: $1"; }
fail() { echo "FAILED: $1"; exit 1; }

sign() { curl -sS -X POST "$API_URL/auth/v1/$1" -H "apikey: $key" -H 'Content-Type: application/json' -d "{\"email\":\"$2@example.com\",\"password\":\"made-up-pass-1\"}" | jq -r '.access_token // empty'; }
rpc() {
  local out
  out=$(curl -sS --fail-with-body -X POST "$API_URL/rest/v1/rpc/$2" -H "apikey: $key" -H "Authorization: Bearer $1" -H 'Content-Type: application/json' -d "$3") || { echo "$2: $out" >&2; return 1; }
  jq -r . <<< "$out"
}
upload() { curl -sS -o /dev/null -w '%{http_code}' -X POST "$API_URL/storage/v1/object/files/$2" -H "apikey: $key" -H "Authorization: Bearer $1" -H "Content-Type: $word" --data-binary "@$3"; }
download() { curl -sS -o "$3" -w '%{http_code}' "$API_URL/storage/v1/object/authenticated/files/$2" -H "apikey: $key" -H "Authorization: Bearer $1"; }
# Every row of every table of ours, and the accounts and file owners, as one line each.
rows() {
  sql -c "select format('select %L, count(*), md5(coalesce(string_agg(t::text, '''' order by t::text), '''')) from public.%I t', tablename, tablename) from pg_tables where schemaname = 'public' order by 1" | while read -r q; do sql -c "$q" < /dev/null; done
  sql -c "select 'users', count(*), md5(string_agg(id::text || email || encrypted_password, '' order by id)) from auth.users"
  sql -c "select 'files', count(*), md5(string_agg(name || coalesce(owner_id, '-') || (metadata->>'mimetype'), '' order by name)) from storage.objects where bucket_id = 'files'"
}

ana=$(sign signup ana); ben=$(sign signup ben)
[ -n "$ana" ] && [ -n "$ben" ] || fail "making the test accounts"
project=$(rpc "$ana" create_project '{"p_name":"Tést project — ñ"}')
head -c 300000 /dev/urandom > "$work/one"; head -c 2000 /dev/urandom > "$work/two"
one="$project/$(cat /proc/sys/kernel/random/uuid).docx"; two="$project/$(cat /proc/sys/kernel/random/uuid).docx"
[ "$(upload "$ana" "$one" "$work/one")" = 200 ] || fail "uploading"
paper=$(rpc "$ana" create_document "$(jq -n --arg p "$project" --arg f "$one" '{p_project: $p, p_title: "Paper", p_file: $f, p_content: [{id: "a", type: "paragraph", runs: [{text: "Tab\there, \\n and “quotes”"}]}]}')")
rpc "$ana" start_draft "{\"p_document\":\"$paper\",\"p_name\":\"Draft\"}" > /dev/null

openssl req -x509 -newkey rsa:3072 -nodes -keyout "$work/private" -out "$work/cert" -days 2 -subj /CN=test 2>/dev/null
BACKUP_CERT=$(cat "$work/cert"); export BACKUP_CERT BACKUP_PRIVATE_KEY="$work/private"
s3 s3api create-bucket --bucket vdocs-backup > /dev/null

scripts/backup.sh
# A second day: only the new file is copied.
[ "$(upload "$ana" "$two" "$work/two")" = 200 ] || fail "uploading again"
sleep 1
scripts/backup.sh
rows > "$work/before"
s3 s3 sync --only-show-errors s3://vdocs-backup "$work/bucket"
[ "$(find "$work/bucket/db" -type f | wc -l)" = 2 ] && [ "$(find "$work/bucket/files" -type f | wc -l)" = 2 ] || fail "two databases and two files saved"
pass "two databases and two files saved"
! grep -rqa -e 'ana@example.com' -e 'Paper' "$work/bucket" || fail "the backup can be read without the key"
pass "the backup can't be read without the key"
if scripts/restore.sh > "$work/log" 2>&1; then fail "restored over a project in use"; fi
grep -q 'already has accounts' "$work/log" || fail "refusing for the right reason"
pass "refuses a project in use"

supabase db reset --no-seed > /dev/null 2>&1 || supabase db reset
[ "$(sql -c 'select count(*) from auth.users')" = 0 ] || fail "wiping"
# Under another name: the restored database still lists the first bucket's files, and would clash with them.
export BACKUP_BUCKET=vdocs-backup-2
s3 s3api create-bucket --bucket vdocs-backup-2 > /dev/null
s3 s3 sync --only-show-errors "$work/bucket" s3://vdocs-backup-2
for _ in $(seq 30); do curl -sf "$API_URL/auth/v1/health" -H "apikey: $key" > /dev/null && break; sleep 1; done

scripts/restore.sh
rows > "$work/after"
diff "$work/before" "$work/after" || fail "every row is back"
pass "every row is back"
ana=$(sign 'token?grant_type=password' ana); ben=$(sign 'token?grant_type=password' ben)
[ -n "$ana" ] && [ -n "$ben" ] || fail "signing in with the old password"
pass "people sign in with their old password"
for f in one two; do
  [ "$(download "$ana" "${!f}" "$work/got")" = 200 ] && cmp -s "$work/$f" "$work/got" || fail "file $f is the same"
  [ "$(download "$ben" "${!f}" "$work/got")" != 200 ] || fail "an outsider can open file $f"
done
pass "files are the same, and only members open them"
[ "$(upload "$ana" "$project/$(cat /proc/sys/kernel/random/uuid).docx" "$work/two")" = 200 ] || fail "working on after the restore"
rpc "$ana" create_project '{"p_name":"Another"}' > /dev/null
pass "people can carry on working"
