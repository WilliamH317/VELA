// src/middleware.ts
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Every route requires sign-in unless it is listed here.
const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/demo(.*)", // reserved for the public demo (Phase 1 step 5)
  "/monitoring(.*)", // Sentry tunnelRoute (next.config.ts); browsers post error reports here
]);

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    // Signed out: page requests redirect to sign-in; other requests
    // (e.g. API routes) get a 404 from Clerk.
    await auth.protect();
  }
});

export const config = {
  // Run on every route. Matcher from Clerk's clerkMiddleware reference:
  // https://clerk.com/docs/reference/nextjs/clerk-middleware
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
