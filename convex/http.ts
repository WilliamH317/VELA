/**
 * Stripe Webhook — Convex HTTP Action
 *
 * POST https://<deployment-name>.convex.site/stripe/webhook
 *
 * Replaces the prior Next.js route at /api/stripe/webhook. Moving the handler
 * into Convex lets us call updateUserTier + getUserByStripeCustomer as
 * internal functions (no public exposure) instead of publishing them as
 * unauthenticated public mutations/queries.
 *
 * CRITICAL SECURITY ORDER (do NOT reorder):
 *   1. Read raw body as text — signature verification requires exact bytes
 *   2. Extract stripe-signature header
 *   3. stripe.webhooks.constructEventAsync(body, signature, STRIPE_WEBHOOK_SECRET)
 *      Must be the async version: Convex bundles Stripe's web build, whose
 *      crypto provider throws when used synchronously.
 *   4. Only then process event data
 *
 * Handled events → subscription field writes:
 *   checkout.session.completed    → tier from session.metadata.tier (pro | enterprise)
 *   customer.subscription.deleted → "free"
 *   customer.subscription.updated → tier from STRIPE_PRICE_* env lookup;
 *                                   an unrecognized price ID is a 500, not a guess
 *
 * Failures that return 500 (so Stripe retries): a missing env var, or any
 * error while applying a verified event, including a user not found.
 *
 * Env vars required in the Convex deployment (all four are checked):
 *   STRIPE_SECRET_KEY         — Stripe SDK init
 *   STRIPE_WEBHOOK_SECRET     — endpoint signing secret (whsec_...)
 *   STRIPE_PRICE_INDIVIDUAL   — price id → pro tier mapping
 *   STRIPE_PRICE_TEAM         — price id → enterprise tier mapping
 *
 * Refs:
 *   Convex HTTP actions: https://docs.convex.dev/functions/http-actions
 *   Stripe webhooks:     https://docs.stripe.com/webhooks
 */

import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import Stripe from "stripe";

function getStripeClient(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    throw new Error(
      "STRIPE_SECRET_KEY not configured in Convex env — set via `npx convex env set STRIPE_SECRET_KEY <value>`",
    );
  }
  return new Stripe(secretKey, { apiVersion: "2026-02-25.clover" });
}

const http = httpRouter();

http.route({
  path: "/stripe/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request): Promise<Response> => {
    // Step 1: raw body as text (signature requires exact bytes)
    const body = await request.text();

    // Step 2: signature header
    const signature = request.headers.get("stripe-signature");
    if (!signature) {
      return new Response(
        JSON.stringify({ error: "Missing stripe-signature header" }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    // Step 3: verify endpoint secret is configured + verify signature
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!endpointSecret) {
      console.error(
        "[Stripe Webhook] STRIPE_WEBHOOK_SECRET not configured in Convex env",
      );
      return new Response(
        JSON.stringify({ error: "Webhook secret not configured" }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    let stripe: Stripe;
    try {
      stripe = getStripeClient();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("[Stripe Webhook]", message);
      return new Response(JSON.stringify({ error: message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    let event: Stripe.Event;
    try {
      event = await stripe.webhooks.constructEventAsync(
        body,
        signature,
        endpointSecret,
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("[Stripe Webhook] Signature verification failed:", message);
      return new Response(
        JSON.stringify({ error: "Signature verification failed" }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    // Price IDs map subscription.updated events to tiers. Without them a
    // tier change can't be applied, so refuse the verified event (500, so
    // Stripe retries). Checked after verification so that unsigned or badly
    // signed requests always get a 400.
    const priceIndividual = process.env.STRIPE_PRICE_INDIVIDUAL;
    const priceTeam = process.env.STRIPE_PRICE_TEAM;
    if (!priceIndividual || !priceTeam) {
      console.error(
        "[Stripe Webhook] STRIPE_PRICE_INDIVIDUAL or STRIPE_PRICE_TEAM not configured in Convex env",
      );
      return new Response(
        JSON.stringify({ error: "Price IDs not configured" }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    // Step 4: process the verified event
    try {
      switch (event.type) {
        case "checkout.session.completed": {
          const session = event.data.object as Stripe.Checkout.Session;
          const clerkId = session.metadata?.clerkId;
          const tier = session.metadata?.tier as
            | "pro"
            | "enterprise"
            | undefined;

          if (!clerkId || !tier) {
            console.error(
              "[Stripe Webhook] Missing metadata in checkout session",
            );
            break;
          }

          const subscriptionId =
            typeof session.subscription === "string"
              ? session.subscription
              : session.subscription?.id;

          const customerId =
            typeof session.customer === "string"
              ? session.customer
              : session.customer?.id;

          // Fetch subscription to get current_period_end (on SubscriptionItem in 2026 API)
          let periodEnd: number | undefined;
          if (subscriptionId) {
            const subscription =
              await stripe.subscriptions.retrieve(subscriptionId);
            const firstItem = subscription.items.data[0];
            if (firstItem) {
              periodEnd = firstItem.current_period_end * 1000;
            }
          }

          const updated = await ctx.runMutation(internal.subscriptions.updateUserTier, {
            clerkId,
            tier,
            ...(customerId !== undefined
              ? { stripeCustomerId: customerId }
              : {}),
            ...(subscriptionId !== undefined
              ? { stripeSubscriptionId: subscriptionId }
              : {}),
            ...(periodEnd !== undefined
              ? { currentPeriodEnd: periodEnd }
              : {}),
          });
          if (!updated) throw new Error("updateUserTier found no user");

          console.log(
            `[Stripe Webhook] checkout.session.completed — user ${clerkId} upgraded to ${tier}`,
          );
          break;
        }

        case "customer.subscription.deleted": {
          const subscription = event.data.object as Stripe.Subscription;
          const customerId =
            typeof subscription.customer === "string"
              ? subscription.customer
              : subscription.customer.id;

          const user = await ctx.runQuery(
            internal.subscriptions.getUserByStripeCustomer,
            { stripeCustomerId: customerId },
          );

          if (user) {
            const updated = await ctx.runMutation(
              internal.subscriptions.updateUserTier,
              { clerkId: user.clerkId, tier: "free" },
            );
            if (!updated) throw new Error("updateUserTier found no user");
            console.log(
              `[Stripe Webhook] subscription.deleted — user ${user.clerkId} downgraded to free`,
            );
          } else {
            console.error(
              `[Stripe Webhook] No user found for Stripe customer ${customerId}`,
            );
          }
          break;
        }

        case "customer.subscription.updated": {
          const subscription = event.data.object as Stripe.Subscription;
          const customerId =
            typeof subscription.customer === "string"
              ? subscription.customer
              : subscription.customer.id;

          const user = await ctx.runQuery(
            internal.subscriptions.getUserByStripeCustomer,
            { stripeCustomerId: customerId },
          );

          if (user) {
            const firstItem = subscription.items.data[0];
            const priceId = firstItem?.price?.id ?? "";
            const priceToTier: Record<string, "pro" | "enterprise"> = {
              [priceIndividual]: "pro",
              [priceTeam]: "enterprise",
            };
            const tier: "pro" | "enterprise" | undefined =
              priceToTier[priceId];
            if (!tier) {
              // Throwing returns 500 and writes nothing; no default tier.
              throw new Error(`Unrecognized price ID: ${priceId}`);
            }
            const periodEndMs = firstItem
              ? firstItem.current_period_end * 1000
              : undefined;

            const updated = await ctx.runMutation(internal.subscriptions.updateUserTier, {
              clerkId: user.clerkId,
              tier,
              ...(periodEndMs !== undefined
                ? { currentPeriodEnd: periodEndMs }
                : {}),
            });
            if (!updated) throw new Error("updateUserTier found no user");
            console.log(
              `[Stripe Webhook] subscription.updated — user ${user.clerkId} period updated`,
            );
          }
          break;
        }

        default:
          // Unhandled event types return 200 (prevents Stripe retry storms)
          break;
      }
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Unknown error";
      console.error(
        `[Stripe Webhook] Error processing ${event.type}:`,
        message,
      );
      // The event is genuine but was not applied. A non-2xx response makes
      // Stripe retry it; returning 200 would lose the tier change for good.
      return new Response(JSON.stringify({ error: "Event processing failed" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

export default http;
