#!/usr/bin/env bash
# Puts a backup made by backup.sh into a NEW, empty Supabase project. Follow README, "Restoring a backup".
# It stops if the project already has accounts, so it can't write over the live one.
#
#   scripts/restore.sh            the newest backup
#   scripts/restore.sh <name>     that one, as named in the bucket's db/ folder
set -euo pipefail
umask 077
: "${DB_URL:?}" "${FILES_URL:?}" "${FILES_REGION:?}" "${FILES_KEY_ID:?}" "${FILES_SECRET:?}"
: "${BACKUP_URL:?}" "${BACKUP_REGION:?}" "${BACKUP_BUCKET:?}" "${BACKUP_KEY_ID:?}" "${BACKUP_SECRET:?}"
: "${BACKUP_PRIVATE_KEY:?the path of your private key file}"

export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
into() { AWS_ACCESS_KEY_ID=$FILES_KEY_ID AWS_SECRET_ACCESS_KEY=$FILES_SECRET AWS_DEFAULT_REGION=$FILES_REGION aws --endpoint-url "$FILES_URL" "$@"; }
from() { AWS_ACCESS_KEY_ID=$BACKUP_KEY_ID AWS_SECRET_ACCESS_KEY=$BACKUP_SECRET AWS_DEFAULT_REGION=$BACKUP_REGION aws --endpoint-url "$BACKUP_URL" "$@"; }
sql() { psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

[ "$(sql -At -c 'select count(*) from auth.users')" = 0 ] || { echo "This project already has accounts. Restore into a new, empty one."; exit 1; }
[ "$(sql -At -c "select count(*) from storage.buckets where id = 'files'")" = 1 ] || { echo "Run every file in supabase/migrations on this project first."; exit 1; }

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# Asks for the key's password once, not for every file.
openssl pkey -in "$BACKUP_PRIVATE_KEY" -out "$work/key"
unlock() { openssl cms -decrypt -binary -inform DER -in "$1" -out "$2" -inkey "$work/key"; }

name=${1:-$(from s3api list-objects-v2 --bucket "$BACKUP_BUCKET" --prefix db/ --output json | jq -r '[.Contents[]?.Key] | sort | last // empty' | sed 's|^db/||')}
[ -n "$name" ] || { echo "There are no backups in the bucket."; exit 1; }
echo "Restoring $name"
from s3 cp --only-show-errors "s3://$BACKUP_BUCKET/db/$name" "$work/db.cms"
unlock "$work/db.cms" "$work/db.tar"
mkdir "$work/db"
tar -xzf "$work/db.tar" -C "$work/db"

# The tables come from the migrations, so only the data goes in. Triggers stay off, or they'd run again for every row.
sql --single-transaction -c 'set session_replication_role = replica' -f "$work/db/data.sql" > /dev/null
echo "Database: restored."

# Uploading a file again makes a new storage record without its uploader, and who uploaded it decides who may read it. Put that back after.
sql -At -F $'\t' -c "select name, coalesce(metadata->>'mimetype', 'application/octet-stream') from storage.objects where bucket_id = 'files' order by name" > "$work/files"
sql -c "\\copy (select name, owner_id from storage.objects where bucket_id = 'files') to '$work/owners'"
from s3api list-objects-v2 --bucket "$BACKUP_BUCKET" --prefix files/ --output json | jq -r '.Contents[]?.Key' | sort > "$work/saved"
missing=0
while IFS=$'\t' read -r file type <&3; do
  key=$(grep -E "^files/[0-9]{4}-[0-9]{2}/" "$work/saved" | grep -F "/$file.cms" | tail -n 1 || true)
  if [ -z "$key" ]; then echo "Not in the backup: $file"; missing=$((missing + 1)); continue; fi
  from s3 cp --only-show-errors "s3://$BACKUP_BUCKET/$key" "$work/file.cms"
  unlock "$work/file.cms" "$work/file"
  into s3 cp --only-show-errors --content-type "$type" "$work/file" "s3://files/$file"
done 3< "$work/files"
sql --single-transaction -c 'create temp table owners (name text, owner_id text)' -c "\\copy owners from '$work/owners'" \
  -c "update storage.objects o set owner_id = w.owner_id, owner = w.owner_id::uuid from owners w where o.bucket_id = 'files' and o.name = w.name"
echo "Files: restored, $missing missing."
[ "$missing" = 0 ]
