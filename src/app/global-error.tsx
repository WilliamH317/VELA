"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#1B3D5C",
          color: "white",
          fontFamily:
            "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        }}
      >
        <div style={{ maxWidth: 480, padding: 32, textAlign: "center" }}>
          <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 12 }}>
            Stormy seas
          </h1>
          <p style={{ opacity: 0.8, marginBottom: 24 }}>
            VELA hit an unexpected squall. The crew has been alerted.
          </p>
          <button
            onClick={reset}
            style={{
              backgroundColor: "#00BCD4",
              color: "#1B3D5C",
              border: "none",
              padding: "12px 24px",
              borderRadius: 8,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Set course again
          </button>
        </div>
      </body>
    </html>
  );
}
