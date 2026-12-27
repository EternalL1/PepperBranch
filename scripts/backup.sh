#!/usr/bin/env bash
# Backs up the whole of vDocs: the database (accounts, projects, drafts, versions) and the uploaded files.
# Everything is locked with BACKUP_CERT before it is sent. Only its private key, which is not here or on GitHub, opens it.
# Run daily by .github/workflows/backup.yml. This repo's logs are public, so print nothing about what is in the backup.
#
#   db/<time>.tar.cms           the database, once a day
#   files/<year-month>/….cms    the files. Each month starts with a full copy, then only new files are added:
#                               vDocs never changes a file, and Supabase's Free plan has a small download limit.
#
# The bucket's own rules delete old copies (README, "Automatic backups"); this script never deletes.
set -euo pipefail
umask 077
: "${DB_URL:?}" "${FILES_URL:?}" "${FILES_REGION:?}" "${FILES_KEY_ID:?}" "${FILES_SECRET:?}"
: "${BACKUP_URL:?}" "${BACKUP_REGION:?}" "${BACKUP_BUCKET:?}" "${BACKUP_KEY_ID:?}" "${BACKUP_SECRET:?}" "${BACKUP_CERT:?}"

# Neither Supabase nor R2 takes every checksum the AWS tool now adds by itself.
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
from() { AWS_ACCESS_KEY_ID=$FILES_KEY_ID AWS_SECRET_ACCESS_KEY=$FILES_SECRET AWS_DEFAULT_REGION=$FILES_REGION aws --endpoint-url "$FILES_URL" "$@"; }
to() { AWS_ACCESS_KEY_ID=$BACKUP_KEY_ID AWS_SECRET_ACCESS_KEY=$BACKUP_SECRET AWS_DEFAULT_REGION=$BACKUP_REGION aws --endpoint-url "$BACKUP_URL" "$@"; }

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
printf '%s\n' "$BACKUP_CERT" > "$work/cert"
lock() { openssl cms -encrypt -binary -stream -aes-256-gcm -outform DER -in "$1" -out "$2" "$work/cert"; }

# The database first, so every file it names is still there to copy.
mkdir "$work/db"
supabase db dump --remote="$DB_URL" -f "$work/db/roles.sql" --role-only
supabase db dump --remote="$DB_URL" -f "$work/db/schema.sql"
# storage.buckets comes from the migrations; the other two are Supabase's own and can't be restored.
supabase db dump --remote="$DB_URL" -f "$work/db/data.sql" --data-only --use-copy \
  -x storage.buckets -x storage.buckets_vectors -x storage.vector_indexes
for table in '"auth"."users"' '"public"."projects"' '"public"."versions"' '"storage"."objects"'; do
  grep -q "^COPY $table" "$work/db/data.sql" || { echo "The database copy is missing $table."; exit 1; }
done
tar -czf "$work/db.tar" -C "$work/db" .
lock "$work/db.tar" "$work/db.cms"
to s3 cp --only-show-errors "$work/db.cms" "s3://$BACKUP_BUCKET/db/$(date -u +%Y-%m-%dT%H%M%SZ).tar.cms"
echo "Database: saved."

month=$(date -u +%Y-%m)
from s3api list-objects-v2 --bucket files --output json | jq -r '.Contents[]?.Key' | sort > "$work/all"
to s3api list-objects-v2 --bucket "$BACKUP_BUCKET" --prefix "files/$month/" --output json \
  | jq -r '.Contents[]?.Key' | sed -e "s|^files/$month/||" -e 's|\.cms$||' | sort > "$work/saved"
comm -23 "$work/all" "$work/saved" > "$work/new"
failed=0
while IFS= read -r file <&3; do
  # One file that can't be read mustn't stop the rest. Its name stays out of the log.
  if from s3 cp --only-show-errors "s3://files/$file" "$work/file" 2>/dev/null && lock "$work/file" "$work/file.cms" \
    && to s3 cp --only-show-errors "$work/file.cms" "s3://$BACKUP_BUCKET/files/$month/$file.cms" 2>/dev/null; then :; else failed=1; fi
done 3< "$work/new"
if [ "$failed" = 1 ]; then echo "Some files could not be copied. The next run tries them again."; exit 1; fi
echo "Files: saved."
