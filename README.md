# Not Alone at Midnight

A quiet website for people carrying grief, loneliness, anxiety, or a hard night.
Built with Next.js 14, Supabase, and Vercel.

## What is functional

- **Blog publishing**: write, save drafts, publish, unpublish, and delete posts at `/admin`. Posts use Markdown, and can include songs (see below).
- **Newsletter signup**: forms on the home, blog, article, book, and about pages. Stores emails, ignores duplicates, supports one-click unsubscribe, and has a CSV export in admin.
- **Book landing page**: `/book`, with a "notify me" list tracked separately (the `source` column on each subscriber).
- **Contact form**: messages are saved and appear in admin.
- Also included: RSS feed, sitemap, robots.txt, and an optional welcome email through Resend.

## Run it on your computer (step by step)

1. Open a terminal in this folder.
2. Run `npm install`.
3. Run `npm run dev`.
4. Open http://localhost:3000.

With no setup, it uses a local file (`.data/store.json`) so everything works right away.

To try the admin area locally:

1. Copy `.env.example` to `.env.local`.
2. Set `ADMIN_PASSWORD` to a long passphrase and `SESSION_SECRET` to any long random string.
3. Restart `npm run dev`, then go to http://localhost:3000/admin.

## Put it live (step by step)

### 1. Create the database
1. In Supabase, create a new project.
2. Open **SQL Editor**, click **New query**.
3. Paste everything from `supabase/schema.sql` and click **Run**.
4. Open **Project Settings > API** and copy the **Project URL** and the **service_role** key.

### 2. Deploy to Vercel
1. Push this folder to a new GitHub repository.
2. In Vercel, click **Add New > Project** and import the repository.
3. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_SITE_URL` (your real address, e.g. https://yourdomain.com)
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ADMIN_PASSWORD`
   - `SESSION_SECRET`
   - `STRIPE_WEBHOOK_SECRET` (the signing secret of a Stripe webhook for `checkout.session.completed` pointing at `/api/stripe/webhook`; each buyer is emailed their own private download link)
4. Click **Deploy**.
5. In Stripe, set the book's Payment Link to redirect after payment to
   `https://yourdomain.com/book/thanks?s={CHECKOUT_SESSION_ID}`.

### 3. Load the starter articles
On your computer, with the same Supabase values set in your terminal, run `npm run seed`.
This adds the five starter articles. It is safe to run twice and never overwrites edits.

### 4. Optional: email
Add `RESEND_API_KEY`, `EMAIL_FROM`, and `CONTACT_TO_EMAIL` in Vercel to send a welcome email
to new subscribers and get contact messages in your inbox. Without them the site still works.

## Where to change the words

- `lib/site.ts`: site name, tagline, book details and themes, crisis lines, navigation.
- `content/seed-posts.mjs`: the starter articles (or edit them in `/admin` after seeding).
- `app/about/page.tsx`: the About page. Please replace it with your own story.
- `app/resources/page.tsx`: the resource list. Please confirm phone numbers and links before launch.

## Putting a song in a blog post (step by step)

A song link on a line by itself turns into a player on the published post.

**A song from Spotify, YouTube, SoundCloud, or Apple Music**
1. Find the song in the app or website and choose **Share > Copy link**.
2. In `/admin`, open the post and paste the link on its own line, with an empty line above and below.
3. Optional: give it a name by writing `[Song name](the link)` instead of the bare link.
4. Click **Publish** (or **Save as draft** and preview it).

Example article text:

```
Some nights I need a song more than advice.

[Hallelujah](https://www.youtube.com/watch?v=y8AWFf7EAc4)

This is the one I play on repeat.
```

**Your own song file (.mp3, .m4a, .wav)**
1. In the post editor, find the **Add a song** box under the article.
2. Click in the article where the song should go.
3. Click **Choose File**, pick the song, then click **Upload song**.
4. A line like `[My Song](https://...mp3)` appears in the article. Click **Publish**.

Uploaded songs are stored in a public Supabase Storage bucket called `blog-songs`, which the site creates the
first time you upload. Files can be up to 50 MB. A link inside a sentence stays an ordinary link.

## Security notes

- The database is only reached from the server. Row level security blocks the public key entirely.
- Admin uses a password plus a signed, httpOnly session cookie. Use a long passphrase.
- Article HTML is sanitized, so scripts in a post body are stripped.
- Forms include a honeypot field and a basic rate limit.
