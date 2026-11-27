import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

// ---------------------------------------------------------------------------
// Security headers (Phase 4b)
// ---------------------------------------------------------------------------
// CSP allowlist is scoped to the third parties VELA actually talks to:
//   Clerk    — auth, iframe challenges, avatars
//   Convex   — HTTPS API + WebSocket subscriptions (wss://*.convex.cloud)
//   Stripe   — Checkout/Portal (js.stripe.com, hooks.stripe.com)
//   Sentry   — via same-origin tunnel at /monitoring (no extra directive needed)
//
// Dev mode needs ws://localhost:* for HMR and 'unsafe-eval' for React refresh.
// ---------------------------------------------------------------------------

const isProd = process.env.NODE_ENV === "production";

function buildCSP(): string {
  const devExtras = isProd
    ? []
    : ["ws://localhost:*", "ws://127.0.0.1:*", "http://localhost:*"];

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // 'unsafe-inline' + 'unsafe-eval' are currently required by Next.js runtime
    // and Clerk's loader. Migrate to nonce-based CSP in a follow-up pass.
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      "'unsafe-eval'",
      "https://*.clerk.accounts.dev",
      "https://*.clerk.com",
      "https://js.stripe.com",
      "https://challenges.cloudflare.com",
    ],
    "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    "img-src": [
      "'self'",
      "data:",
      "blob:",
      "https://img.clerk.com",
      "https://images.clerk.dev",
      "https://*.stripe.com",
    ],
    "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
    "connect-src": [
      "'self'",
      "https://*.convex.cloud",
      "wss://*.convex.cloud",
      "https://*.clerk.accounts.dev",
      "https://*.clerk.com",
      "https://clerk-telemetry.com",
      "https://api.stripe.com",
      ...devExtras,
    ],
    "frame-src": [
      "'self'",
      "https://*.clerk.accounts.dev",
      "https://*.clerk.com",
      "https://js.stripe.com",
      "https://hooks.stripe.com",
      "https://challenges.cloudflare.com",
    ],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "upgrade-insecure-requests": [],
  };

  return Object.entries(directives)
    .map(([name, values]) =>
      values.length > 0 ? `${name} ${values.join(" ")}` : name,
    )
    .join("; ");
}

const securityHeaders: Array<{ key: string; value: string }> = [
  { key: "Content-Security-Policy", value: buildCSP() },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: [
      "camera=()",
      "microphone=()",
      "geolocation=()",
      "payment=(self \"https://js.stripe.com\")",
      "interest-cohort=()",
    ].join(", "),
  },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

if (isProd) {
  securityHeaders.push({
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  });
}

// ---------------------------------------------------------------------------

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

const sentryEnabled = Boolean(
  process.env.SENTRY_DSN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT
);

export default sentryEnabled
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      silent: !process.env.CI,
      widenClientFileUpload: true,
      tunnelRoute: "/monitoring",
      disableLogger: true,
      automaticVercelMonitors: true,
    })
  : nextConfig;
