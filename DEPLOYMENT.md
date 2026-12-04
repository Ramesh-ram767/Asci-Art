# OUR LITTLE UNIVERSE — Deployment & Production Checklist

## 1. Hosting & Build Configuration (Vercel Recommended)

- **Framework Preset:** Vite
- **Build Command:** `npm run build` (`tsc -b && vite build`)
- **Output Directory:** `dist`
- **SPA Routing:** Configured in `vercel.json` (`/(.*) -> /index.html`) so direct links and page refreshes work across all views.

## 2. Environment Variable Separation

### Frontend-Safe Variables (Set in Vercel / Hosting Environment)
Never place backend AI or payment secrets into `VITE_*` variables.
- `VITE_SUPABASE_URL` — Your Supabase Project URL (`https://<ref>.supabase.co`)
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Your Supabase publishable/anon key
- `VITE_SUPABASE_BUCKET` — `file_storage`
- `VITE_PAINTING_ENGINE_FUNCTION` — Deployed Painting Engine Edge Function slug (e.g. `clever-responder` or `painting-engine`)
- `VITE_SUPPORT_EMAIL` — *(Optional)* Public contact email shown on Support pages

### Backend-Only Secrets (Set ONLY in Supabase Dashboard → Edge Functions → Secrets)
- `GEMINI_API_KEY` — Google Gemini (`gemini-2.5-flash` scene analysis, prompt enhancement, story generation)
- `CLOUDFLARE_ACCOUNT_ID` — Cloudflare 32-char hex Account ID
- `CLOUDFLARE_API_TOKEN` — Cloudflare Workers AI API Token
- `PHONEPE_MERCHANT_ID` — *(After PhonePe merchant onboarding)*
- `PHONEPE_CLIENT_ID` / `PHONEPE_CLIENT_SECRET` / `PHONEPE_CLIENT_VERSION` *(or `PHONEPE_SALT_KEY` / `PHONEPE_SALT_INDEX` depending on approved PhonePe API product)*
- `PHONEPE_ENV` — `sandbox` or `production`
- `APP_BASE_URL` — Your production HTTPS domain (e.g. `https://your-domain.com`)

## 3. GitHub & Vercel Deployment Steps

1. Initialize Git (if not initialized) and push to a private/public GitHub repository (`.gitignore` already excludes `.env` and `dist/`):
   ```bash
   git init
   git add .
   git commit -m "Prepare production build and subscription foundation"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. In **Vercel Dashboard → Add New Project**, import your GitHub repository.
3. Add the `VITE_*` frontend-safe environment variables in **Project Settings → Environment Variables**.
4. Click **Deploy**.
5. *(Optional Custom Domain)* Add your domain in **Vercel → Settings → Domains** and update your DNS `A` / `CNAME` records as prompted.

## 4. Required Supabase Dashboard Configuration for Production

1. **Authentication → URL Configuration:**
   - Set **Site URL** to your production URL (e.g. `https://your-domain.com`).
   - Add `https://your-domain.com/**` (and `http://localhost:5173/**`, `http://localhost:5174/**` for local dev) to **Redirect URLs**.
2. **Storage:** Ensure bucket `file_storage` remains private (`public = false`) with per-user RLS policies.
3. **Database Migrations:** Apply all files in `supabase/migrations/` in chronological order in **Supabase SQL Editor**.

## 5. Post-Deployment Verification Checklist

- [ ] Homepage, ASCII Studio, Memories, Art Painting, Painting Engine, Subscriptions, Feedback, Privacy, Security, and Terms load without console errors.
- [ ] Hard refresh (`F5`) on any view recovers cleanly via `vercel.json` rewrite.
- [ ] Sign in via Magic Link / Email + Password redirects back to the production domain.
- [ ] Uploading to `Memories` and `Painting Engine` saves to `file_storage/<user_id>/...` and loads via signed URLs.
- [ ] Mobile (`375px`), tablet (`768px`), and desktop (`1280px+`) layouts render without horizontal overflow.
