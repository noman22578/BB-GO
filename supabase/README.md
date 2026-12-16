# Supabase setup

The existing `schema.sql` is kept unchanged. Apply the additive migration in
`migrations/` to the Supabase project before using the authentication, profile,
feed, or chat features.

1. Link the Supabase CLI to the intended project and run `supabase db push`.
2. Deploy the `username-login` and `owner-bootstrap` Edge Functions.
3. In Supabase Edge Function Secrets, set `OWNER_ADMIN_EMAIL` to the verified
   owner's email. Do not put that value in frontend configuration or GitHub
   source files. Supabase's Edge runtime supplies the project URL, anon key,
   and service-role key.
4. Configure the web app with `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY`. The anon key is intended for browser use; never
   expose the service-role key.
5. In Supabase Auth settings, enable email confirmation and configure the
   production site's allowed redirect URL.

Owner promotion happens only after a verified user signs in and the Edge
Function atomically claims the one-time owner lock. Username login is handled
server-side so account email addresses are not exposed by profile lookup.

Chat sending and per-post daily comment limits are enforced by database
functions. Chat rows become unreadable after three hours without a new message;
expired rows are purged when a new chat for the same pair is created.
