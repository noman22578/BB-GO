# Supabase setup

The existing `schema.sql` is kept unchanged. Apply the additive migration in
`migrations/` to the Supabase project before using the authentication, profile,
feed, or chat features.

1. Link the Supabase CLI to the intended project and run `supabase db push`.
2. Deploy the `email-login`, `username-login`, `signup`, and `owner-bootstrap`
   Edge Functions.
3. In Supabase Edge Function Secrets, set `OWNER_ADMIN_EMAIL` to the verified
   owner's email. Do not put that value in frontend configuration or GitHub
   source files. Supabase's Edge runtime supplies the project URL, anon key,
   and service-role key.
4. Configure the web app with `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY`. The anon key is intended for browser use; never
   expose the service-role key.
5. In Supabase Auth settings, enable email confirmation and configure the
   production site's allowed redirect URL.
6. Set `GEMINI_API_KEY` as a Supabase Edge Function secret. Never place a Gemini
   key in `src`, `.env`, GitHub Actions variables, or public configuration.
7. Set `OWNER_ADMIN_EMAIL` to the permanent verified owner email. This value
   should exist only in Edge Function secrets, not in source code or the
   browser.
8. Each authenticated account can send 15 BB GO AI messages per rolling
   24-hour window. `ai_usage.reset_at` is enforced server-side; provider
   failures refund the consumed message.

Apply both additive migrations:

1. `20261216120000_auth_roles_feed_profile_chat.sql`
2. `20261216130000_stories_safety_video_monetization.sql`

The `video-processing` Edge Function is intentionally a queue boundary, not a
browser upload tool. Burn-in/FFmpeg requires a dedicated worker with the
official watermark asset, original media, queue credentials, and no public
service-role key. The downloaded file must be processed before browser
download; CSS overlays alone are not sufficient.

Netlify deployment:

`netlify.toml` configures the SPA redirect and security headers. Netlify's
attribution badge is controlled by Netlify's site/account settings or eligible
paid plan; hiding it with CSS or JavaScript does not change provider terms and
is not implemented. Use an approved custom domain or plan setting instead.

Owner promotion happens only after a verified user signs in and the Edge
Function atomically claims the one-time owner lock. Username login is handled
server-side so account email addresses are not exposed by profile lookup.

Chat sending and per-post daily comment limits are enforced by database
functions. Chat rows become unreadable after three hours without a new message;
expired rows are purged when a new chat for the same pair is created.

Apply the security, analytics, and monetization migration:

`supabase/migrations/20261216140000_security_analytics_monetization.sql`

Secrets may be deployed without adding them to source control:

```sh
export SUPABASE_PROJECT_REF="<project-ref>"
export OWNER_ADMIN_EMAIL="<verified-owner-email>"
export GEMINI_API_KEY="<new-reissued-key>"
./scripts/configure-supabase-secrets.sh
```

Revoke any key already exposed publicly before creating or configuring a new
key. Never commit `.env`, service-role keys, Gemini keys, or owner credentials.

Authentication lock migrations:

`supabase/migrations/20261216160000_auth_lock_17_attempts.sql`
and `supabase/migrations/20261217100000_auth_audit_hardening.sql`

The web app routes password login and signup through Edge Functions. Server-side
checks fail closed if lock storage or audit recording is unavailable. The
normalized email is locked for three days after 17 failed attempts in a rolling
24-hour window; username login resolves and records against the account email.
The auth trigger also blocks locked users from creating a new auth identity.
Audit, security-event, admin-action, and login-attempt rows are append-only;
public/authenticated clients cannot invoke lock mutation RPCs.

Supabase Auth's public API remains reachable to clients holding the public anon
key. Configure a compatible Auth password-verification hook and provider-side
rate limits if the same lock policy must cover direct Auth API calls outside
these app Edge Functions. Do not treat the browser app's Edge Function routing
alone as a global Auth API restriction.

Apply the final hardening migration:

`supabase/migrations/20261216150000_hardening_mfa_media_admin.sql`

This migration adds media asset records, malware/scan state, admin audit actions,
admin-only moderation functions, appeal submission, and permanent owner-only
watermark locking. Owner-only watermark lock requires the service role and
must be called once after the official asset hash and URL are known.

Video processing worker requirements:

1. Deploy with FFmpeg and ClamAV.
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` only in worker secrets.
3. Configure `app_settings.watermark_asset_url` from server-side configuration.
4. Keep videos at 500 MB and 10 minutes or less.
5. Use the processed public URL for playback and downloads.
