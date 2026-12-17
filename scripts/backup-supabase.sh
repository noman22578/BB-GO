#!/usr/bin/env sh
set -eu

: "${SUPABASE_DB_URL:?Set a restricted Supabase PostgreSQL connection URL}"
: "${BACKUP_DIR:=./backups}"

mkdir -p "$BACKUP_DIR"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
backup_file="$BACKUP_DIR/bb-go-$timestamp.dump"

pg_dump --format=custom --no-owner --no-acl "$SUPABASE_DB_URL" > "$backup_file"
chmod 600 "$backup_file"
echo "Backup created: $backup_file"
