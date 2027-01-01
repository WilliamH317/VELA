# VELA runbook

Production: https://vela-kappa-two.vercel.app (Vercel) + the Convex production deployment.

## Deploy

Push to `main`. Vercel builds with:

```
npx convex deploy --cmd 'npm run build'
```

`convex deploy` uses `CONVEX_DEPLOY_KEY` to find the production deployment,
runs `npm run build` with `NEXT_PUBLIC_CONVEX_URL` set to it, and only then
pushes Convex functions and schema. If the build fails, nothing is pushed. If
either step fails, the Vercel deployment fails and the current one stays live.

## Roll back

**A Vercel rollback does not roll back Convex functions or data.** Functions
were already pushed by `convex deploy` during the build, and data is never
touched by a deploy. Check that the older frontend still works against the
current Convex functions before rolling back only one side.

**Vercel (frontend):** Project → Production Deployment → Instant Rollback, pick
the deployment, confirm. After a rollback Vercel stops assigning the production
domain to new pushes. To resume, promote a deployment (Manage → promote, or
`vercel promote <deployment-url>`). Rollback keeps the deployment's original
env vars. See https://vercel.com/docs/instant-rollback.

**Convex functions:** Convex has no rollback command. Redeploy known-good code:
`git revert <bad-commit>` and push to `main`. The Vercel build runs
`convex deploy` again, which updates functions and the frontend together.

**Convex data:** restore a backup from the Convex dashboard (Production →
Settings → Backups → the backup's menu → Restore). Restore is destructive: it
replaces existing data with the backup's, so take a fresh backup first. Backups
don't include code or env vars. Scheduled backups need the Convex Pro plan;
otherwise use "Backup Now" before risky changes. See
https://docs.convex.dev/database/backup-restore.

## Rotate a secret

For Convex, set values in the dashboard (Production → Settings → Environment
Variables) or with `npx convex env set --prod NAME`, which prompts for the
value so it stays out of shell history. Vercel applies env var changes only to
new deployments, so redeploy after changing one there. Revoke the old value
only after the new one is live.

| Secret | Issue a new one in | Update in |
|---|---|---|
| `ANTHROPIC_API_KEY` | Anthropic Console → API keys | Convex Production |
| `STRIPE_SECRET_KEY` | Stripe Dashboard → Developers → API keys | Vercel Production **and** Convex Production |
| `STRIPE_WEBHOOK_SECRET` | Stripe → the webhook destination → signing secret | Convex Production |
| `CLERK_SECRET_KEY` | Clerk Dashboard → API keys | Vercel Production |
| `CONVEX_DEPLOY_KEY` | Convex Dashboard → Production → Settings → deploy key | Vercel Production |
| `SENTRY_AUTH_TOKEN` (if set) | Sentry → auth tokens | Vercel Production |

## Where each env var lives

Names only. Values are never committed.

| Variable | Vercel Production | Convex Production |
|---|---|---|
| `CONVEX_DEPLOY_KEY` | ✓ | |
| `NEXT_PUBLIC_CONVEX_URL` | set by `convex deploy` during the build | |
| `NEXT_PUBLIC_APP_URL` | ✓ (required; the build fails without it) | |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | ✓ | |
| `CLERK_SECRET_KEY` | ✓ | |
| `CLERK_JWT_ISSUER_DOMAIN` | | ✓ |
| `ANTHROPIC_API_KEY` | | ✓ |
| `ANTHROPIC_MODEL`, `ANTHROPIC_MAX_TOKENS` (optional) | | ✓ |
| `STRIPE_SECRET_KEY` | ✓ | ✓ |
| `STRIPE_PRICE_INDIVIDUAL`, `STRIPE_PRICE_TEAM` | ✓ | ✓ |
| `NEXT_PUBLIC_STRIPE_PRICE_INDIVIDUAL`, `NEXT_PUBLIC_STRIPE_PRICE_TEAM` | ✓ | |
| `STRIPE_WEBHOOK_SECRET` | | ✓ |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` (optional) | ✓ | |

Leave `ANTHROPIC_MODEL` unset to use the default in `convex/lib/models.ts`.

## Verify the Stripe webhook

The endpoint is a Convex HTTP action:
`https://<production-deployment>.convex.site/stripe/webhook`.

1. **Stripe:** open the webhook destination and check its event deliveries.
   Each delivery should show HTTP 200. A 400 means a missing or bad signature
   (usually a `STRIPE_WEBHOOK_SECRET` mismatch); a 500 means the handler failed
   after verifying the signature. Stripe retries failed deliveries.
2. **Convex:** check production logs in the dashboard (Production → Logs) or
   with `npx convex logs --prod`. Failures log with the `[Stripe Webhook]`
   prefix, for example `[Stripe Webhook] Signature verification failed:`.
3. To test end to end, run a test-mode checkout from `/upgrade`, then confirm
   the delivery succeeded and the user's `subscription` changed in the
   Convex `users` table.
