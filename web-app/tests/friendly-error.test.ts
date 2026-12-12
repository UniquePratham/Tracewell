import { describe, it, expect } from "vitest";
import { friendlyError, friendlyThrown, NETWORK_ERROR } from "@/lib/friendly-error";

describe("friendlyError", () => {
  it("rewrites the verify page's missing-token message", () => {
    expect(friendlyError(400, "Query parameter ?ref=<qrToken> is required")).toMatch(/twq_/);
  });
  it("maps status codes when the server text is technical", () => {
    expect(friendlyError(400, "Invalid sample payload")).toMatch(/fields/);
    expect(friendlyError(429, undefined)).toMatch(/Wait a moment/);
    expect(friendlyError(503, "Prisma P1001")).toMatch(/our side/);
    expect(friendlyError(0)).toBe(NETWORK_ERROR);
  });
  it("passes Error Prevention Engine sentences through", () => {
    const msg = "Pending transfer TR-12 already exists for this sample.";
    expect(friendlyError(409, msg)).toBe(msg);
  });
  it("treats a thrown TypeError as a network failure", () => {
    expect(friendlyThrown(new TypeError("Failed to fetch"))).toBe(NETWORK_ERROR);
  });
});
