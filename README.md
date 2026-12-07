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

### Email confirmation and password reset

KasiConnect supplies its own branded sign-in, registration, forgot-password, reset-password, email-confirmation, and password-updated screens. The callback routes are:

- `/auth/sign-in`
- `/auth/sign-up`
- `/auth/forgot-password`
- `/auth/confirm`
- `/auth/reset-password`
- `/auth/password-updated`
- `/admin` (administrator-only sign-in and control centre)

In **Supabase → Authentication → URL Configuration**:

1. Set **Site URL** to `https://kasiconnect26.netlify.app` (or the production domain you actually deploy).
2. Add these exact redirect URLs to the allow list, replacing the production origin if it differs:
   - `https://kasiconnect26.netlify.app/auth/confirm`
   - `https://kasiconnect26.netlify.app/auth/reset-password`
   - `https://kasiconnect26.netlify.app/` (Google OAuth returns to the site origin)
   - `http://localhost:5173/auth/confirm`
   - `http://localhost:5173/auth/reset-password`
   - `http://localhost:5173/` (local Google OAuth)
3. Keep the **Confirm signup** and **Reset password** email templates enabled. Example subjects:
   - Confirm signup: `Confirm your KasiConnect account`
   - Reset password: `Reset your KasiConnect password`

   Their HTML bodies can use this KASI-branded pattern; use it in each template and customize the surrounding copy while retaining `{{ .ConfirmationURL }}`:

   ```html
   <div style="font-family:Arial,sans-serif;max-width:560px;margin:32px auto;padding:32px;color:#26352d;border:1px solid #e8e5da;border-radius:8px">
     <p style="color:#a77c25;font-weight:700;letter-spacing:1px">KASICONNECT</p>
     <h1 style="color:#123f32;font-size:24px">Confirm your email</h1>
     <p>Welcome to KasiConnect. Confirm your email address to continue.</p>
     <p><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 20px;color:#fff;background:#123f32;text-decoration:none;border-radius:4px">Confirm email</a></p>
     <p style="font-size:13px;color:#727a70">If you did not request this, you can ignore this email.</p>
   </div>
   ```

   For **Reset password**, change the heading and button label to “Reset your password” and “Choose a new password”. The app supplies the confirmation or reset callback as the redirect target; do not replace the action link with a Supabase dashboard URL.
4. Deploy the application after changing the frontend code. Test registration and reset using an email inbox you control; Google OAuth remains configured separately as described above.

Supabase's default email sender has delivery and rate limits and is intended for limited testing. If it does not reliably deliver messages, an administrator can enable a custom SMTP server in **Supabase → Project Settings → Authentication → SMTP Settings** (the exact menu label can vary). Obtain these values from an SMTP provider you choose: sender email, sender name, SMTP host, port, username, and password. Use the provider's recommended TLS/port settings and verify its sender domain. No provider or paid service has been selected or added by this project. SMTP credentials belong only in the Supabase dashboard/provider, never in this repository, frontend environment variables, or browser code. Check the provider's pricing before enabling a paid service.

The public browser API cannot reveal the SMTP password or reliably establish whether custom SMTP is configured. Verify SMTP, email templates, and URL allow-list values in the Supabase dashboard; do not share screenshots containing credentials.

## Add your Supabase links and keys

1. Create a Supabase project.
2. In **Project Settings → API**, copy the **Project URL** and the **publishable key** (or legacy `anon` key).
3. Paste them into the project-root `.env.local`:

   ```dotenv
   VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_KEY
   ```

   `src/lib/supabase.js` reads these values. It also accepts `VITE_SUPABASE_ANON_KEY` for older projects. Restart `npm run dev` after editing the file.
4. In the Supabase **SQL Editor**, apply any migrations that are not already installed, in order (do not rerun migrations that have already been applied):
   - `supabase/migrations/202612030001_initial_schema.sql`
   - `supabase/migrations/202612050001_community_profiles_and_sharing.sql`
   - `supabase/migrations/202612060001_business_directory_and_portfolios.sql`
   - `supabase/migrations/202612070001_community_post_comment_moderation.sql`
   - `supabase/migrations/202612070002_admin_password_only.sql`
   - `supabase/migrations/202612070003_admin_dashboard_metrics.sql`

   If the first three migrations are already installed, apply `202612070001_community_post_comment_moderation.sql`, `202612070002_admin_password_only.sql`, then `202612070003_admin_dashboard_metrics.sql`, in that order. If the admin-auth migration is already installed, apply only `202612070003_admin_dashboard_metrics.sql`. Check the live database before applying anything; do not rerun migrations that are already installed.

   The second migration adds personal and additional profiles, follows, posts, private attachments, likes, threaded comments, saves, blocks, reports, notifications, business verification requests, announcements, and a private CV document bucket. It creates the profile-image and private-attachment Storage buckets and applies row-level security. Existing accounts receive a personal community profile when the migration runs; new accounts receive one automatically.

   The business directory migration adds an RLS-protected curated business table and seeds the featured businesses without replacing existing rows. The supplied flyer portfolio pages also have local profile details so they remain available if the migration is not applied yet; additional Supabase-managed profiles use unique slugs, and approved marketplace business listings can open an ID-based portfolio page. Do not rerun SQL manually if the migration has already been applied.
5. In **Authentication → URL Configuration**, set the local site URL to `http://localhost:5173` while developing. Configure your deployed URL before launch.

   The community moderation migration preserves existing published posts, makes new posts and comments pending by default, keeps attachments private until approval, and adds moderation history and in-app decision notifications. The admin-auth migration makes the shared database authorization helper require the trusted admin role and a password authentication claim while rejecting OAuth claims. The dashboard-metrics migration adds a read-only, administrator-checked RPC for accurate counts; it creates no tables and returns no resident details. Apply each missing migration in order before using the approval dashboard. To authorize an administrator, merge `role: "admin"` into the intended Auth user's existing `app_metadata` using trusted Supabase user-management controls or a server-side Admin API; preserve other App Metadata fields and never put this role in user-editable metadata, profiles, or frontend code. After assigning the role, have the administrator sign out and back in to refresh the claim. Admins sign in at `/admin`; Google OAuth remains available to residents, but OAuth sessions cannot access admin tools or admin RLS operations. Ordinary visitors can browse without an account and must sign in to post or comment.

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
- Community posts and comments enter a pending moderation queue. Admins can review submissions at `/admin`; pending posts and their attachments are not publicly visible. Residents see their post status and receive approval/rejection notifications.
- The administrator control centre includes a responsive navy sidebar, real dashboard counts, pending post/comment review, approved/rejected post lists, and recorded moderation activity. The file manager, direct post authoring, business/content management, resident management, events, and broader reports still require later implementation and live-schema verification; those sections are visibly marked as not yet available rather than showing fabricated data.
- Administrators with that trusted claim can review reports, remove posts, suspend all community profiles for a reported account, process business verification requests and publish/remove public community announcements. Community suspension prevents new community posting and uploads but does not revoke the Supabase sign-in session.
- Responsive collapsible navigation, device-aware app-store section, and persisted light/dark mode.

The community migration adds the database and storage authorization foundations. Account suspension, report resolution, business verification and announcement management require the trusted Supabase `app_metadata.role = "admin"` claim; never use a client-side admin toggle or expose a service-role key. Employer-specific roles, CV sharing with employers, reviews and dedicated product/price-list management are not enabled in this phase. CVs are intentionally private to their owner until a secure employer-sharing workflow exists. Supabase migrations must be applied to enable the features; this repository does not include live credentials or a configured Supabase project for end-to-end account testing.
