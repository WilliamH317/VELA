// app/layout.tsx
import "./globals.css";
import type { Metadata } from "next";

// Base for relative metadata URLs (og:image, twitter:image, og:url).
// Without it Next falls back to localhost or Vercel system env vars, so
// fail loudly instead of shipping localhost links.
const appUrl = process.env.NEXT_PUBLIC_APP_URL;
if (!appUrl) {
  throw new Error(
    "NEXT_PUBLIC_APP_URL is not set. It is required for metadataBase (social preview URLs)."
  );
}

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: "VELA — Navigate Your Knowledge",
  description:
    "AI-powered knowledge management for agency teams. Stop searching, start navigating.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}