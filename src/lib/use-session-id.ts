// src/lib/use-session-id.ts
"use client";

import { useState } from "react";

export function useSessionId(): string {
  // Lazy initializer: runs once per component instance, not on every render.
  const [sessionId] = useState(
    () => `session_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  );
  return sessionId;
}