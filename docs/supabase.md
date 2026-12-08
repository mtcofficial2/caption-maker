# Sign-in and sync

Designs, templates, photos, and the last opened design stay in this browser (IndexedDB, with settings also mirrored in local storage). Signing in copies them to a Supabase account so the same work opens on another device. The app still works with no account, and it still works offline.

Sign-in is an email magic link. The first time someone uses an email, that creates the account. Opening the link must happen in the same browser that requested it. Google sign-in is not turned on; `src/lib/account/providers.ts` is where it can be enabled after the Google provider exists in Supabase.

## Checklist

1. Create a project at [supabase.com](https://supabase.com).
2. In the SQL editor, paste and run `supabase/migrations/20261208120000_account_sync.sql` (the same SQL is in `static/account-schema.sql`). This creates the tables, turns on row level security, and adds the private photo bucket. It is safe to run again.
3. In Authentication → Providers, enable **Email**. Leave magic links available. You do not need a password.
4. In Authentication → URL configuration:
   - Set **Site URL** to the public address of this app, for example `https://your-name.github.io/caption-maker/` or `https://studio.example/`.
   - Add **Redirect URLs** for the magic-link return path on every origin you use:
     - `https://your-name.github.io/caption-maker/auth/callback`
     - `http://127.0.0.1:5173/auth/callback`
     - `http://localhost:5173/auth/callback`
5. In Project Settings → API, copy the project URL and the **anon** or **publishable** key. Do not use the service role or secret key.
6. For a published build, set these at build time (they are public; they are not secret keys):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   The live site reads them from the committed `.env.production` file. GitHub Actions secrets with the same names override that file when they are set. An empty secret is ignored so it does not wipe the committed values. Copy `.env.example` to `.env` only for a local experiment against a different project.

## What sync does

- Each signed-in person can read and write only their own rows.
- Designs, templates, and settings use the later `updated_at`. A tie leaves both copies as they are.
- A deletion removes the local copy unless this device edited that item later.
- The first sign-in uploads work that exists only on this device and downloads work that exists only on the account. Nothing already saved here is thrown away.
- Signing out clears the session on this device only. Other devices stay signed in. Local designs remain.
