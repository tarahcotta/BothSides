# BothSides

**Live:** https://bothsides.business

BothSides gives small-business owners a fair way to answer a bad Google or Yelp review. Instead of arguing in a 4,000-character reply box, the owner publishes a public **case file**: the original review, their own statement, the records that back it up, and a timeline of what happened. Then they post a short reply on the review platform that links to it.

## What it does

- **Passwordless sign-in.** Owners and reviewers sign in with Google or with a 6-digit code sent to their email (no password). The same code creates an account for someone new. One email is one account, whichever way they sign in. Visitors don't need an account to read cases.
- **Server-saved cases with public pages.** Each published case lives at `/cases/<slug>`, so the link can be shared anywhere.
- **Evidence uploads with honest labels.** Owners can attach receipts, photos, and messages (4 MB per file; large photos are resized in the browser). Each case gets a badge that describes what was shared, never a claim that it was checked:
  - **Records attached** — at least one file is uploaded.
  - **Records named, not shown** — records are listed but no files are attached.
  - **Owner statement only** — no records listed.
  - The business profile is labeled **Business-provided profile**.
- **Privacy check before upload.** Every file opens in a check screen on the owner's device before it uploads. An automatic scan reads the text (a PDF's own text, or OCR with tesseract.js for images and scans) and blacks out likely card numbers, phone numbers, emails, street addresses, birthdays, ID numbers, and names written after labels like "Bill to:". The owner can untick any of them and draw more boxes. Images are re-encoded (dropping hidden location data) and PDFs are flattened to images, so nothing under a box survives. The OCR engine and English model are served from this site (`public/ocr/`, copied from `@tesseract.js-data/eng` on install by `scripts/copy-ocr-model.mjs`), never a CDN, and the file never leaves the device until the owner approves it.
- **Suggest a description (AI).** Next to "Describe what this file shows", owners can ask for an AI draft of the file's text alternative. It runs only when they press the button, only on their own uploaded file, and sends the stored copy, which is the blacked-out one. The request goes through the Vercel AI Gateway with zero data retention and no training. The draft appears beside the field, never in it, until the owner picks **Use this**, and the field says "AI draft, not edited yet" until they change it. Drafts that repeat card numbers, phones, emails, addresses or labelled names are thrown away. Code: `src/app/(frontend)/describe-actions.ts`, `src/lib/describe-file.ts`.
- **Check my statement.** A rule-based checker flags wording that reads as a rebuttal (accusations, speculation, private details, shouting) and offers a few undoable fixes. It never adds claims.
- **Ready-to-post review reply.** After publishing, the owner sees a reply for Google or Yelp with the case link, sized to each platform's limits, with copy buttons.
- **Owner editing with public history.** Owners can edit their side (statement and records) after publishing. The case shows "Updated <date>" and a public **Earlier versions** list. The customer's review, rating, and name can only be changed by an admin.
- **Sourced timeline.** New cases need two dates: the service or visit, and when the review was posted. "I only know the month" is a full answer. Owners can add contacts, a reply, a refund offer, a resolution or something else, each with a one-line note. Every date shows who vouches for it: **From a record** (linked to one of the case's files, which readers can open), **Business says** (typed in, no record), or **Recorded by BothSides** (publish, edits, reviewer reply; owners can't change these). The time between events is shown as a plain measurement ("47 days"), with no comment on it. The server rejects future dates, a review dated before the service, and links to files that aren't on the case. Date edits land in **Earlier versions**. Cases from before timelines still render, with only BothSides' own dates. Rules: `src/lib/timeline-rules.ts`; page and form: `src/app/(frontend)/CaseTimeline.tsx`.
- **Reviewer replies.** Every case shows whether the reviewer has replied. A reviewer can add their side at `/cases/<slug>/respond`: they sign in with Google, write a reply, and paste a claim code (`BothSides code: BS-XXXXXX`) into their original Google or Yelp review. An admin checks for the code and publishes the reply, which then shows under the review labeled **Confirmed as the reviewer**. Business owners can't reply to their own cases. Edits after publishing keep a public history. Once their reply is public, the reviewer can also answer "Did you sign this?" for customer-signed records and "Is this date right?" for each timeline date; the answer shows next to it. A date answer is stored with the date it was about, so if the business changes the date, the answer stops applying.
- **Reviewer names shortened.** Readers see "Dana K.", never the full name. The full name is admin-only (field access), and an admin can show it in full if the reviewer asks.
- **Report this case.** Anyone can report a case at `/cases/<slug>/report` (or paste a link at `/report`), pick files to take down, and leave an optional email. Reports land in **Moderation → Reports** in `/admin`. Setting a report's decision hides or restores the case, or takes down or restores the files; readers see "File removed by BothSides after a report". When an owner edits a hidden case, a new report is opened so a moderator can restore it.
- **Draft policies.** `/terms` and `/takedown` are drafts and say so on the page. They need a lawyer's review; items in [brackets] are still open.

## Stack

- [Next.js 16](https://nextjs.org) (App Router) + React 19
- [Payload 4](https://payloadcms.com) (beta) for data, uploads, auth, and the `/admin` panel
- Tailwind CSS v4
- Hosting: Vercel, with Neon Postgres and Vercel Blob

### Where things live

| Path | What it is |
| --- | --- |
| `src/app/(frontend)/` | The public app. `BothSidesApp.tsx` is the main client component; `cases/[slug]/` is the public case page. |
| `src/collections/` | Payload collections: `Users` (owners), `BusinessProfiles`, `Cases`, `EvidenceFiles`, plus `Admins` and `Media`. |
| `src/lib/` | Shared logic: evidence badge rules, review-reply templates, Google OAuth, case queries. |
| `src/payload.config.ts` | Uses Figma's backend inside Figma Make, and `src/payload.standalone.ts` (Postgres + Blob) everywhere else. |
| `vercel/` | Vercel install and build scripts, and the Postgres migrations. |
| `src/app/(payload)/` | Generated by Payload. Don't edit. |

## Working on the code

### GitHub is the source of truth

This project started in Figma Make, and Make's GitHub sync is **one-way**: it pushes to `main` and never pulls. A push from the Make file can overwrite work merged on GitHub. **Don't push from Figma Make.** Make changes on a branch here, open a pull request, and test on the Vercel preview.

### Run it locally

You need Node 24 and pnpm 10 (see `.mise.toml`), a Postgres database, and the environment variables below.

```bash
bash vercel/install.sh                  # installs deps with the vendored UI kit
export PAYLOAD_STANDALONE=true          # use Postgres + Blob instead of Figma's backend
export DATABASE_URL=postgres://...      # a local or Neon dev database
export PAYLOAD_SECRET=...               # any long random string
pnpm payload migrate                    # create the tables
pnpm dev
```

`vercel/install.sh` edits `pnpm-workspace.yaml` and `pnpm-lock.yaml` to point at the vendored kit. Don't commit those two changes.

## Deploying on Vercel

Every push and pull request builds on Vercel. `vercel.json` runs `vercel/install.sh` and `vercel/build.sh`, which apply pending migrations and then run `next build`.

### Environment variables

Set these in the Vercel project. Never commit their values.

| Variable | What it's for |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string (`POSTGRES_URL` also works). |
| `PAYLOAD_SECRET` | Long random string that signs login tokens. |
| `BLOB_STORE_ID` or `BLOB_READ_WRITE_TOKEN` | The **Public** Vercel Blob store for site media. Vercel now connects stores with OIDC, which adds only `BLOB_STORE_ID`; the app signs Blob requests with the deployment's OIDC token. An older connection's token also works. |
| `EVIDENCE_BLOB_STORE_ID` or `EVIDENCE_BLOB_READ_WRITE_TOKEN` | A second, **Private** Blob store that holds evidence files (`src/lib/private-blob-storage.ts`). Private files have no public URL; they are only served through `/api/evidence-files/file/...`, after Payload's access rules pass. If unset, evidence falls back to the public store. |
| `GOOGLE_CLIENT_ID` | Google OAuth client for owner sign-in. |
| `GOOGLE_CLIENT_SECRET` | Secret for that client. |
| `GOOGLE_REDIRECT_URI` | Optional. Overrides the redirect URI worked out from the request host. |
| `RESEND_API_KEY` | Sends sign-in code emails. Added by the Resend integration from the Vercel Marketplace. Without it, production refuses email sign-in ("isn't switched on yet") and other environments write the code to the server log instead of sending it. |
| `EMAIL_FROM` | Sender for those emails, e.g. `BothSides <sign-in@bothsides.business>`. Its domain must be verified in Resend. |
| `NOTICES_FROM` | Optional. Sender for emails to owners about their cases (reviewer replies, reports, moderation). Defaults to `EMAIL_FROM` with the mailbox swapped for `notices@`, on the same verified domain. |
| `SITE_URL` | Optional. Origin used in email links, e.g. `https://bothsides.business`. On Vercel production it defaults to the project's production domain. |
| `NOTICE_DAILY_CAP`, `NOTICE_MONTHLY_CAP` | Optional. Most owner notices sent per 24 hours / 30 days (defaults 60 and 2000). Resend's free plan allows 100 a day and 3,000 a month in total, so the rest is left for sign-in codes. Reviewer-reply emails stop at two-thirds of the cap; report and moderation emails use all of it. |
| `AI_GATEWAY_API_KEY` | Optional on Vercel, where the AI Gateway signs in with the deployment's OIDC token. Needed anywhere else for **Suggest a description**. |
| `AI_DESCRIPTION_MODEL` | Optional. AI Gateway model for file descriptions (default `anthropic/claude-sonnet-5.5`). It must read images and PDFs and have zero-data-retention providers. |
| `AI_DESCRIPTIONS` | Optional. Set to `off` to hide **Suggest a description**. |
| `NEXT_PUBLIC_SUPPORT_URL` | Optional. Your Buy Me a Coffee page, e.g. `https://buymeacoffee.com/yourname`. Shows a short **Buy me a coffee** note at the end of About only. Must be `https://`. Read at build time, so redeploy after changing it. Unset hides the link. |
| `NEXT_PUBLIC_ADSENSE_CLIENT` | Optional. Google AdSense publisher ID (`ca-pub-…`). Ads and `/ads.txt` stay off until it's set. Public by design. Read at build time, so redeploy after changing it. |
| `NEXT_PUBLIC_ADSENSE_SLOT_HOME` | Ad unit ID for the slot under the case feed on Home. Leave unset to show no ad there. |
| `NEXT_PUBLIC_ADSENSE_SLOT_ABOUT` | Ad unit ID for the slot at the end of About. |

Without the database variables the public pages still build, but `/admin` and `/api` return errors.

### Setting up the private evidence store

1. In the Vercel project, open **Storage**, choose **Create Storage**, then **Blob**, and set access to **Private**.
2. When connecting it to the project, set the environment variable prefix to `EVIDENCE_BLOB`, so Vercel creates `EVIDENCE_BLOB_STORE_ID` (or `EVIDENCE_BLOB_READ_WRITE_TOKEN` with a token connection) and leaves the public store's variables alone. Check the name in **Settings → Environment Variables** and rename it if Vercel chose another.
3. Redeploy. New evidence uploads go to the private store. Older files are still read from the public store until you move them.
4. Move older files once (dry run first; it lists what it would move):
   ```bash
   vercel env pull .env.production.local --environment=production
   set -a; source .env.production.local; set +a
   PAYLOAD_STANDALONE=true pnpm exec payload run vercel/move-evidence-to-private.ts
   PAYLOAD_STANDALONE=true pnpm exec payload run vercel/move-evidence-to-private.ts --apply
   ```
   It copies each evidence file to the private store, checks the copy, then deletes the public one. Delete `.env.production.local` afterwards.

### Turning on AI descriptions

The AI Gateway bills the Vercel team. In the Vercel dashboard, open **AI Gateway** for the team that owns the project and add a payment method or credits; without them the gateway refuses requests and the button says suggestions are paused. Set a monthly budget there too (**AI Gateway → Budgets**). Each suggestion is one image or short PDF, roughly half a cent with the default model. No key is needed on Vercel. Requests are tagged `feature:evidence-description` in the gateway's logs.

### Turning on ads

Ads appear only on Home and About, below the content, never on case pages, forms, sign-in or the reviewer reply page (`src/app/(frontend)/AdSlot.tsx`, `src/lib/ads.ts`). Every request is non-personalized (`npa=1`).

1. Apply at [AdSense](https://adsense.google.com) with `bothsides.business`, and add your payment details there (never share them anywhere else).
2. In **Ads → By ad unit**, create two **Display** ad units ("Home", "About"). Copy each `data-ad-slot` number.
3. In Vercel, set `NEXT_PUBLIC_ADSENSE_CLIENT` and the two slot variables, then redeploy. Check `https://bothsides.business/ads.txt` shows the `google.com, pub-…` line.
4. In **Ads → By site**, keep **Auto ads OFF**. The script stays loaded when a visitor moves from Home to a form, and Auto ads would place ads there.
5. In **Privacy & messaging**, create the **European regulations** message (Google's certified consent tool for the EU, UK and Switzerland) and publish it for `bothsides.business`.
6. In **Brand safety → Blocking controls**, block sensitive categories that could look like taking a side, and add the advertiser URLs of reputation-management and review-removal services as you spot them.

### Google redirect URIs

The redirect URI is the site's origin plus `/api/users/oauth/google/callback`, for example:

```
https://bothsides.business/api/users/oauth/google/callback
```

Google doesn't allow wildcards, so register every host you sign in from (production domain, `*.vercel.app` URLs you test on) in the Google Cloud console.

### Cleaning up Neon preview branches

If the Neon integration's preview branching is on, Neon makes a database branch named `preview/<git-branch>` for each PR and only removes it when Vercel deletes the deployments, months later. `.github/workflows/neon-preview-cleanup.yml` deletes it as soon as the PR is closed or merged. It needs, in GitHub **Settings → Secrets and variables → Actions**:

- Secret `NEON_API_KEY_BS`: a Neon API key (Neon Console → Account settings → API keys).
- Variable `NEON_PROJECT_ID_BS`: the Neon project id (Neon Console → the project → Settings). A secret with that name works too.

Without them the workflow does nothing. To clear old branches once, run the workflow by hand from the **Actions** tab: it deletes every `preview/*` branch whose Git branch has no open PR (leave **dry run** ticked first to see the list).

### First deploy: create the admin account

On Vercel, `/admin` uses email and password. `/admin/create-first-user` stays open to anyone until the first admin exists, so **create the admin account right after the first deploy**.

### Checking reviewer replies

In `/admin`, open **Reviewer replies** and filter by status **Pending**. Replies with a **Code added at** time are ready. For each one, open its case, follow **View the original review**, and look for the claim code in the review text. Set the status to **Published** only if the code is there; otherwise set **Declined** and fill in **Decline reason**, which the reviewer sees. There are no email alerts yet, so check this list regularly.

## Rules for changes

- **Every schema change needs a migration.** After changing a collection, generate one against a throwaway Postgres and commit the new files in `vercel/migrations`:
  ```bash
  docker run -e POSTGRES_PASSWORD=pw -p 5432:5432 postgres:17   # in another terminal
  bash vercel/new-migration.sh describe_the_change
  ```
  The script never touches a real database. `vercel/build.sh` applies the migration on the next deploy.
- **Pages that read Payload at build time need a fallback.** Wrap the query and return an empty result when `isPayloadUnavailable(error)` (from `src/lib/cases.ts`) is true. Otherwise any build without database variables fails.
- **No "Verified" claims.** BothSides shows what an owner shared, not whether it's true. Keep badge and profile copy descriptive.
- **Use Payload access rules for ownership.** Owners and admins share the auth cookie, so access checks must look at `req.user.collection`.
- Don't edit files under `src/app/(payload)/` or the scripts in `.figma/make/`.
