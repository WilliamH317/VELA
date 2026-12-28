// components/user-setup.tsx
"use client";

import { useUser } from "@clerk/nextjs";
import { useConvex } from "convex/react";
import { api } from "convex/_generated/api";
import { useEffect } from "react";

export function UserSetup() {
  const { user, isLoaded } = useUser();
  const convex = useConvex();

  useEffect(() => {
    if (!isLoaded || !user) return;

    const createUser = async () => {
      try {
        // The record is keyed by the signed-in identity on the server.
        await convex.mutation(api.users.createOrSync, {
          email: user.emailAddresses[0]?.emailAddress || "",
          name: user.fullName || "",
          imageUrl: user.imageUrl,
        });
      } catch (error) {
        // createOrSync returns the existing record instead of failing, so any
        // error here is real.
        console.error("[UserSetup] createOrSync failed:", error);
      }
    };

    createUser();
  }, [user, isLoaded, convex]);

  return null;
}