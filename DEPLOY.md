# Deploying Z-Level — easy & scalable

Z-Level needs a **long-lived container** (minutes-long Veo jobs + ffmpeg + a
Python poller — no serverless timeout survives that). The architecture that
stays easy *and* scales:

```
                 ┌─────────────────────────────────────────┐
   visitors ───► │  web  (Next.js app + published-site CDN) │  autoscale on CPU
                 └──────────────┬──────────────────────────┘
                                │ enqueue job row
                                ▼
                 ┌─────────────────────────────────────────┐
                 │  Supabase Postgres  ── public.jobs queue │  managed
                 └──────────────┬──────────────────────────┘
                                │ claim_job (FOR UPDATE SKIP LOCKED)
                                ▼
                 ┌─────────────────────────────────────────┐
   Imagen/Veo ◄─ │  worker  (ffmpeg + Veo, 1 job at a time) │  scale by instance count
   ffmpeg        └──────────────┬──────────────────────────┘
                                ▼
                       Supabase Storage (assets)
```

**The scaling rule:** web scales on traffic; worker scales on generation
volume. `N worker instances = N concurrent generations` — they pull distinct
jobs via row-locking, so just raise the worker count. The DB/queue/storage tier
is Supabase, already managed.

Recommended host: **Render** (one committed `render.yaml`, push-to-deploy,
managed TLS + wildcard domains, first-class background workers). Railway and
Fly.io alternatives are at the bottom.

---

## 0. Prerequisites
- The repo on GitHub (done: `github.com/rajuw892/z-level`).
- A Supabase project (have one: `tqvldhelckyxawzpgvyg`).
- A Render account.
- A domain you control (e.g. `zlevel.app`) for the app + published sites.
- A GCP service account JSON with Vertex AI access.

---

## 1. Supabase — data tier

**1a. Apply migrations in order.** Supabase Studio → SQL Editor → paste & run
each file from `supabase/migrations/`, oldest filename first:

```
20260101_base_schema.sql       ← tables, RLS, signup trigger (skip if already applied)
20260522_rate_limits.sql
20260522_webhook_events.sql
20260523_publish_routing.sql
20260524_project_versions.sql
20260525_github_connections.sql
20260603_jobs_queue.sql        ← creates public.jobs + claim_job()
20260604_jobs_payload.sql      ← MUST run after jobs_queue (renamed so it sorts after)
20260604_email_state.sql
20260604_site_views.sql
20260607_credits_atomic.sql
20260607_schema_unify.sql
20260607_signup_grant.sql      ← cuts signup grant to 25 credits (1 trial site)
20260607_signup_guard.sql
20260608_jobs_spec_type.sql
20260608_lifecycle.sql
20260608_referrals.sql
20260609_harden_function_grants.sql
20260609_harden_trigger_fn_grants.sql
20260703_leads.sql             ← lead capture (forms → inbox + email)
20260704_site_views_enrich.sql ← analytics page/uniques columns
20260705_subscriptions.sql     ← plan billing columns
```
(Or `supabase link` once, then `supabase db push` — applies them in filename
order, which is now correct.) All are idempotent (`if not exists` /
`create or replace`) so re-running is safe.

Post-apply sanity check:
```sql
select column_name from information_schema.columns
  where table_name = 'profiles'
  and column_name in ('plan','dodo_subscription_id','plan_renews_at'); -- 3 rows
select count(*) from public.leads;      -- 0, but the table exists
```

**1b. Create the Storage bucket.** Studio → Storage → New bucket:
- Name: `project-assets`
- Public: **off** (the app serves files through signed URLs / its own routes)

**1c. Auth redirect URLs.** Studio → Authentication → URL Configuration →
add `https://zlevel.app/auth/callback` (and your Render URL during testing).

---

## 2. Render — compute tier (the easy part)

1. **New → Blueprint**, connect the GitHub repo. Render reads `render.yaml` and
   proposes two services: `zlevel-web` and `zlevel-worker`.
2. Click **Apply**. Render builds the Dockerfile (ffmpeg + python baked in) and
   creates both services.
3. Fill the secrets it prompts for (every `sync:false` key). See the table
   below. Both services need the Supabase + Google + AI keys; only `web` needs
   the Dodo / GitHub-OAuth / public keys.

> **Start even simpler:** delete the `worker` service from `render.yaml` and set
> `zlevel-web`'s `ZLEVEL_INLINE_WORKER` to `1`. One box runs everything; jobs
> still survive restarts (they're durable rows). Split the worker back out when
> generation load grows — no code change.

### Secrets to set (Render dashboard)

| Key | Where to get it | Services |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | web + worker |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same | web + worker |
| `SUPABASE_SERVICE_ROLE_KEY` | same (keep secret!) | web + worker |
| `NEXT_PUBLIC_APP_URL` | `https://zlevel.app` | web |
| `GCP_SA_JSON` | **paste the entire service-account JSON** (entrypoint writes it to a file) | web + worker |
| `GOOGLE_API_KEY` | GCP console | web + worker |
| `DODO_PAYMENTS_API_KEY` / `DODO_PAYMENTS_WEBHOOK_SECRET` | Dodo dashboard | web |
| `DODO_PRODUCT_SUB_STARTER` / `_SUB_PRO` / `_SUB_STUDIO` | Dodo recurring product ids (see below) | web |
| `OPENAI_API_KEY` | optional inspiration-analysis fallback | web + worker |
| `GITHUB_OAUTH_CLIENT_ID` / `_SECRET` / `_REDIRECT_URI` | GitHub OAuth app | web |
| `BREVO_API_KEY` / `EMAIL_FROM` | Brevo (verify the sender domain there first) | web + worker |
| `NEXT_PUBLIC_SENTRY_DSN` / `SENTRY_DSN` / `NEXT_PUBLIC_POSTHOG_KEY` | optional | web |

> Credentials note: `GCP_SA_JSON` is the easiest path — paste the JSON, the
> container entrypoint materializes it to a file and points
> `GOOGLE_APPLICATION_CREDENTIALS` at it (both Node and the Python poller need a
> file). Alternatively use a Render **Secret File** mounted at a path and set
> `GOOGLE_APPLICATION_CREDENTIALS` to that path.

---

## 3. DNS, domains & TLS

**App + wildcard for published sites.** In Render → `zlevel-web` → Settings →
Custom Domains, add:
- `zlevel.app` and `www.zlevel.app`
- `*.zlevel.app`  ← every published site lives at `{slug}.zlevel.app`

Render shows the DNS records to create at your registrar (an `ALIAS`/`A` for the
apex, `CNAME` for `www` and the wildcard → `zlevel-web.onrender.com`). Render
auto-provisions TLS, including the wildcard.

**Customer custom domains** (a paying user pointing `www.theirbrand.com` at their
site): the in-app flow already issues a TXT token and verifies DNS. Point
`CUSTOM_DOMAIN_CNAME_TARGET` at `zlevel-web.onrender.com` (done in `render.yaml`)
so the UI tells customers the right CNAME. To make the cert automatic at scale,
have the verify step call Render's API to add the domain to the web service
(Render then issues the cert). Until that's wired, add verified domains in the
dashboard.

---

## 4. Wire the external callbacks

- **Dodo webhook URL:** `https://zlevel.app/api/webhooks/dodo` (the route
  verifies the Standard-Webhooks signature and is idempotent). Subscribe to
  `payment.*`, `subscription.*`, `refund.*`, and `dispute.*` events.
- **GitHub OAuth callback:** `https://zlevel.app/api/integrations/github/callback`
  (match `GITHUB_OAUTH_REDIRECT_URI`).

### Dodo products (create in the dashboard, live mode)

| Product | Type | Price | Wire up via |
|---|---|---|---|
| Basic subscription | **recurring, monthly** | $19 | `DODO_PRODUCT_SUB_BASIC` env |
| Starter subscription | **recurring, monthly** | $29 | `DODO_PRODUCT_SUB_STARTER` env |
| Pro subscription | **recurring, monthly** | $49 | `DODO_PRODUCT_SUB_PRO` env |
| Studio subscription | **recurring, monthly** | $199 | `DODO_PRODUCT_SUB_STUDIO` env |
| Starter pack (top-up) | one-time | $20 | product id must be `starter` |
| Pro pack (top-up) | one-time | $100 | product id must be `pro` |
| Studio pack (top-up) | one-time | $250 | product id must be `studio` |

Grant rules (already in the webhook): subscriptions credit monthly on
`subscription.active` / `subscription.renewed` ONLY; one-time packs credit on
`payment.succeeded` ONLY (guarded by `pack_id` metadata) — so a subscription's
payment events can never double-grant. Cancellation / on-hold / failure drops
the plan to `free`; already-granted credits stay.

**Margin guard:** plans grant monthly credits, spent freely (a site = 20,
a chat edit = 1): Basic $19 = 35cr, Starter $29 = 55cr, Pro $49 = 90cr,
Studio $199 = 380cr.
`SUBSCRIPTION_PLANS` in `apps/web/lib/pricing.ts` holds ≥90% gross even at
WORST-CASE utilization (every credit on Veo regens; validated COGS: 20
credits ↔ ~$0.89 of veo-3.1-fast + Imagen). Do not raise allowances without
re-running the table in that file.

---

## 5. Launch smoke test (~$1 of API spend, ~15 min — none of it optional)

1. Sign up fresh → 25 trial credits land.
2. **Generate with a restaurant-style prompt** → the plan must show menu +
   location sections. (This exercises the live Gemini spec path with the
   goal-aware composition rules — local testing only covered the fallback
   parser.) Watch `zlevel-worker` logs: job claim → Imagen → Veo → ffmpeg.
3. Approve plan → approve keyframes → built site scrolls with depth parallax
   reacting to the mouse; About/Menu/Contact pages linked in the nav.
4. Make a chat edit; revert it from version history.
5. **Publish** → `https://{slug}.zlevel.app` live; paste the URL into a Slack/X
   composer — the og.jpg card must unfurl.
6. **Submit the contact form** on the live site → lead appears in Studio →
   Leads tab AND the owner email arrives via Brevo.
7. Reload the published site twice → Studio → Stats shows the views.
8. **Subscribe to Starter with a real card** → back on /billing the plan badge
   reads Current, credits +60, and `credit_transactions` shows
   `subscription:activate:starter`. Then cancel in Dodo → plan drops to free.
9. **Export both ZIPs**; `pnpm install && pnpm dev` the Next.js one — it must
   boot to the working site.
10. Kill the worker mid-job (Render → Restart). On boot it re-claims the
    in-flight job — nothing lost.

## 5b. Launch-week watchlist

- Seed the public gallery with 5–10 curated sites (an empty gallery is a dead
  first impression).
- Brevo dashboard: watch the first sends for bounces / spam placement.
- Sentry/PostHog: alert on generation-failure spikes — a bad Veo day burns
  refunds quietly.

---

## 6. Scaling levers (when you need them)

| Pressure | Lever |
|---|---|
| Web latency / RPS | `render.yaml` web `scaling.maxInstances` ↑ (autoscale on CPU) |
| Generation backlog | `zlevel-worker` `numInstances` ↑ — each adds one concurrent job |
| ffmpeg OOM / slow | worker `plan` ↑ (more RAM/CPU) |
| DB connections | Supabase plan ↑ + use the pooled connection string |
| Published-site egress | already cached hard at the CDN (`s-maxage` on `/_sites`); add Cloudflare in front of `*.zlevel.app` for global edge |
| Scratch disk pressure | attach a Render disk to the worker at `/data` |

Keep at least 1 worker instance always on (Render workers don't auto-sleep), or
the queue won't drain.

---

## Alternatives

**Railway (even simpler):** New Project → Deploy from GitHub. Add two services
off the same repo/Dockerfile — one web, one with `ZLEVEL_INLINE_WORKER=1`. Set
env vars, add a wildcard domain. No blueprint file needed; config lives in the
dashboard.

**Fly.io (most control, best multi-region + wildcard certs):** convert
`render.yaml` to a `fly.toml` with a `[processes]` block (`web` + `worker`),
`fly secrets set …`, `fly certs add "*.zlevel.app"`. Best if you want sites
served from regions close to visitors.
