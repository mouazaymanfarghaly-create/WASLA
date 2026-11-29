# وَصلة | WASLA
A bilingual peer-learning community website built with HTML, CSS, JavaScript and Supabase.

## Included features
- Email/password sign-up and login
- Arabic/English interface with RTL/LTR switching
- Member profiles and learning/teaching skill lists
- Community feed, topic tags, comments and post deletion by author
- Discover/search members
- Private one-to-one chat with Supabase Realtime
- Report content and a basic admin review screen
- Row Level Security policies and a server-side function to create/reuse private conversations

## 1) Create the Supabase project
1. Create a project at https://supabase.com.
2. Open **Project Settings → API** and copy the Project URL and `anon` / publishable key.
3. In Supabase **SQL Editor**, open `supabase/schema.sql`, paste the entire file, and run it.
4. In `app.js`, replace:
   - `YOUR_SUPABASE_URL`
   - `YOUR_SUPABASE_ANON_KEY`
   with your project's URL and anon/publishable key.

Never put a `service_role` key in this website or in GitHub.

## 2) Publish on GitHub Pages
1. Upload `index.html`, `app.js`, and the `supabase` folder to the root of a GitHub repository.
2. Open **Settings → Pages**.
3. Select **Deploy from a branch**, choose `main` and `/ (root)`, then Save.
4. In Supabase **Authentication → URL Configuration**, add your GitHub Pages URL to **Site URL** and **Redirect URLs**.

You can also deploy the same files on Vercel or Netlify. No build step is required.

## 3) Make an admin account
1. Register your own account through the website.
2. In Supabase **Table Editor → profiles**, find your row.
3. Change `role` from `member` to `admin`.

Do not let users choose their own role. The profile update policy intentionally does not allow members to change the role field through the app.

## Important launch checks
- Configure email confirmation and a password reset flow in Supabase before public launch.
- Set reasonable rate limits and review Supabase Auth security settings.
- Add a moderator process and publish community rules and a privacy notice.
- This first release intentionally supports text-only private messages (no file uploads, location sharing, or voice/video calls).
- Test signup, profile editing, posting, comments, reporting, and two-account chat before inviting members.

## Database tables
`profiles`, `posts`, `comments`, `conversations`, `conversation_members`, `messages`, `reports`.
