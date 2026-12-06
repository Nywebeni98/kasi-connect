# KasiConnect

A responsive community marketplace built with React, Vite, JavaScript and CSS. Supabase provides authentication and the PostgreSQL database.

## Run the app

From this folder:

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

The website can run without Supabase configured. Search, accounts and listing submissions will stay in setup mode until you are ready to connect the backend.

## Deploy to Netlify

The included `netlify.toml` configures the Vite production build (`npm run build`), publishes `dist`, and enables the single-page app fallback. Connect this repository in Netlify; the app is at the repository root, so no base directory is needed.

In **Site configuration → Environment variables**, add:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
```

Use the Project URL and publishable key shown in Supabase **Project Settings → API Keys**. For older projects, `VITE_SUPABASE_ANON_KEY` is also supported as an alternative to `VITE_SUPABASE_PUBLISHABLE_KEY`. These keys are browser-visible; never set a Supabase secret/service-role key. Netlify injects these variables during the Vite build, so redeploy after adding or changing them. Run the Supabase migrations listed below before enabling community features.

### Enable Continue with Google

The sign-in and sign-up dialogs use Supabase OAuth with Google and return visitors to the current site origin. Configure the provider in Supabase before testing:

1. In **Supabase → Authentication → Providers → Google**, enable Google and enter the OAuth client ID and client secret from Google Cloud.
2. In Google Cloud, add the callback URL shown by Supabase's Google provider settings to the OAuth client's **Authorized redirect URIs**. This callback is the Supabase Auth callback URL, not the Netlify site URL.
3. In **Supabase → Authentication → URL Configuration**, set the Site URL to your production Netlify URL and add your local development URL and production URL to the redirect URL allow list (for example `http://localhost:5173` and `https://YOUR-SITE.netlify.app`).
4. Test Google sign-in on both the deployed site and local site. Netlify preview domains also need to be on the Supabase redirect allow list if you use them.

## Add your Supabase links and keys

1. Create a Supabase project.
2. In **Project Settings → API**, copy the **Project URL** and the **publishable key** (or legacy `anon` key).
3. Paste them into the project-root `.env.local`:

   ```dotenv
   VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_KEY
   ```

   `src/lib/supabase.js` reads these values. It also accepts `VITE_SUPABASE_ANON_KEY` for older projects. Restart `npm run dev` after editing the file.
4. In the Supabase **SQL Editor**, run the migrations in order:
   - `supabase/migrations/202612030001_initial_schema.sql`
   - `supabase/migrations/202612050001_community_profiles_and_sharing.sql`
   - `supabase/migrations/202612060001_business_directory_and_portfolios.sql`

   The second migration adds personal and additional profiles, follows, posts, private attachments, likes, threaded comments, saves, blocks, reports, notifications, business verification requests, announcements, and a private CV document bucket. It creates the profile-image and private-attachment Storage buckets and applies row-level security. Existing accounts receive a personal community profile when the migration runs; new accounts receive one automatically.

   The business directory migration adds an RLS-protected curated business table and seeds the featured businesses without replacing existing rows. The supplied flyer portfolio pages also have local profile details so they remain available if the migration is not applied yet; additional Supabase-managed profiles use unique slugs, and approved marketplace business listings can open an ID-based portfolio page. Do not rerun SQL manually if the migration has already been applied.
5. In **Authentication → URL Configuration**, set the local site URL to `http://localhost:5173` while developing. Configure your deployed URL before launch.

The Project URL and publishable/anon key are intended for browser use. Row Level Security is enabled by the migration. **Never put a Supabase service-role/secret key, database password or PostgreSQL connection string in this React app or any `VITE_` variable.** Vite exposes `VITE_` values to every browser user.

## Mobile app store links

The website includes Google Play and Apple App Store download buttons, device detection, and a navigation link to the download section. The buttons are intentionally disabled until the native apps have official store listings. No example or unofficial URLs are used.

After each app is published, put the official listing URLs in `.env.local`:

```dotenv
VITE_GOOGLE_PLAY_URL=
VITE_APP_STORE_URL=
```

Paste the actual URLs after the `=` signs. Do not copy example or placeholder URLs.

The app validates these hosts before rendering clickable links. Restart Vite after changing `.env.local`. Both stores remain visible on every device; Android and iPhone visitors get their matching store highlighted. The web version continues to work without installing either app.

The light/dark theme toggle is saved on the visitor's device and follows the operating-system theme on first visit. The supplied light and dark logo files are selected with the active theme.

### If you add a separate backend later

The current app uses Supabase directly as its backend; there is no separate API server yet. If you later add one, its public base URL can be configured as a frontend `VITE_API_BASE_URL` setting and read by the frontend API client. Put the backend's PostgreSQL `DATABASE_URL` and any private credentials in that backend's own untracked `.env` file, never in `kasiconnect-app/.env.local`.

## Current functionality

- Responsive KasiConnect homepage using both supplied logo variants and the brand palette (deep green and gold).
- Search approved listings by keywords, town/city and listing type.
- Curated business directory with shareable, Supabase-backed portfolio pages, services, galleries and available contact links.
- Email sign-up and sign-in using Supabase Auth.
- Authenticated users can submit business, property, service, item and job listings. New listings are private to their owner until an administrator approves them.
- Row-level security lets users manage their own listings and prevents users from approving their own submissions.
- Community profiles can represent a person, business, professional or landlord under one account; profile fields include location, bio, interests, skills and privacy.
- Professional profiles include portfolio fields and PDF CV upload. CV files use a separate private bucket and owner-only access policy; profile visibility does not make CV files public.
- Business profiles include category, opening hours, products/services and an optional explicitly public contact field. Business updates and product posts can use the community feed.
- Community posts support public, follower-only and private audiences; image previews and JPG/PNG/WebP, PDF, DOC/DOCX and MP4 attachments are supported (five files, 50 MB each). Attachment sharing requires an explicit confirmation, and stored attachments use a private bucket with audience-aware access policies.
- Community interactions include follow/unfollow, likes, comments and replies, link sharing, saved posts, blocking, reporting and interaction notifications. Report review is restricted to sessions with the trusted Supabase `app_metadata.role = "admin"` claim.
- Administrators with that trusted claim can review reports, remove posts, suspend all community profiles for a reported account, process business verification requests and publish/remove public community announcements. Community suspension prevents new community posting and uploads but does not revoke the Supabase sign-in session.
- Responsive collapsible navigation, device-aware app-store section, and persisted light/dark mode.

The community migration adds the database and storage authorization foundations. Account suspension, report resolution, business verification and announcement management require the trusted Supabase `app_metadata.role = "admin"` claim; never use a client-side admin toggle or expose a service-role key. Employer-specific roles, CV sharing with employers, reviews and dedicated product/price-list management are not enabled in this phase. CVs are intentionally private to their owner until a secure employer-sharing workflow exists. Supabase migrations must be applied to enable the features; this repository does not include live credentials or a configured Supabase project for end-to-end account testing.
