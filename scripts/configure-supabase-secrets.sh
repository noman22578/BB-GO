#!/usr/bin/env sh
set -eu

if ! command -v supabase >/dev/null 2>&1; then
  echo "Supabase CLI is required: https://supabase.com/docs/guides/cli" >&2
  exit 1
fi

: "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF}"
: "${OWNER_ADMIN_EMAIL:?Set OWNER_ADMIN_EMAIL}"
: "${GEMINI_API_KEY:?Set GEMINI_API_KEY}"

supabase link --project-ref "$SUPABASE_PROJECT_REF"
supabase db push
supabase secrets set "OWNER_ADMIN_EMAIL=$OWNER_ADMIN_EMAIL" "GEMINI_API_KEY=$GEMINI_API_KEY"

supabase functions deploy email-login
supabase functions deploy username-login
supabase functions deploy signup
supabase functions deploy owner-bootstrap
supabase functions deploy bb-go-ai
supabase functions deploy video-processing
