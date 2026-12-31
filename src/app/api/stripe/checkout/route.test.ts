// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

// Stand-ins for Clerk and Stripe: no network, no real keys.
const { authMock, stripeCtor, createSession } = vi.hoisted(() => ({
  authMock: vi.fn(),
  stripeCtor: vi.fn(),
  createSession: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: authMock }));

vi.mock("stripe", () => ({
  default: class {
    checkout = { sessions: { create: createSession } };
    constructor(...args: unknown[]) {
      stripeCtor(...args);
    }
  },
}));

import { POST } from "./route";

function checkoutRequest(): NextRequest {
  return new NextRequest("http://localhost:3000/api/stripe/checkout", {
    method: "POST",
    body: JSON.stringify({ priceId: "price_test_individual" }),
    headers: { "content-type": "application/json" },
  });
}

describe("POST /api/stripe/checkout", () => {
  const savedKey = process.env.STRIPE_SECRET_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({ userId: "user_test123" });
    createSession.mockResolvedValue({ url: "https://checkout.example/session" });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    if (savedKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = savedKey;
    vi.restoreAllMocks();
  });

  it("returns 500 and creates no session when STRIPE_SECRET_KEY is unset", async () => {
    delete process.env.STRIPE_SECRET_KEY;

    const res = await POST(checkoutRequest());

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.checkoutUrl).toBeUndefined();
    expect(stripeCtor).not.toHaveBeenCalled();
    expect(createSession).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(
      "[Stripe Checkout] STRIPE_SECRET_KEY is not set",
    );
  });

  it("creates the client per request and a session when the key is set", async () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_made_up_for_this_test";

    const res = await POST(checkoutRequest());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      checkoutUrl: "https://checkout.example/session",
    });
    expect(stripeCtor).toHaveBeenCalledTimes(1);
    expect(stripeCtor.mock.calls[0][0]).toBe("sk_test_made_up_for_this_test");
    expect(createSession).toHaveBeenCalledTimes(1);
  });
});
