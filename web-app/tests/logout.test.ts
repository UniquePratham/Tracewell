import { describe, it, expect, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth", () => ({
  SESSION_COOKIE_NAME: "tracewell_session",
  getSessionUser: vi.fn(async () => null),
}));
vi.mock("@/lib/audit", () => ({ recordAuditLog: vi.fn(async () => undefined) }));

import { POST } from "@/app/api/auth/logout/route";

const ROOT = join(__dirname, "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const rel = join(dir, name);
    if (statSync(join(ROOT, rel)).isDirectory()) return sourceFiles(rel);
    return /\.(ts|tsx)$/.test(name) ? [rel] : [];
  });
}

describe("logout route", () => {
  it("expires the session cookie with the attributes login set it with", async () => {
    const res = await POST(new NextRequest("http://localhost/api/auth/logout", { method: "POST" }));
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^tracewell_session=;/);
    expect(cookie).toMatch(/Max-Age=0/i);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).not.toMatch(/Domain=/i);

    const login = read("src/app/api/auth/login/route.ts");
    expect(login).toMatch(/sameSite: "lax",\s*path: "\/",\s*secure: process\.env\.NODE_ENV === "production"/);
    expect(login).not.toMatch(/domain:/);
  });

  it("is never cached", async () => {
    const res = await POST(new NextRequest("http://localhost/api/auth/logout", { method: "POST" }));
    expect(res.headers.get("cache-control")).toContain("no-store");
  });
});

describe("sign-out entry points", () => {
  it("all go through signOutToLogin, which does a full navigation to /login", () => {
    const shell = read("src/components/app-shell.tsx");
    expect(shell).toMatch(/export async function signOutToLogin[\s\S]*?clearSessionCache\(\);\s*window\.location\.replace\("\/login"\)/);

    const callers = sourceFiles("src").filter((f) => read(f).includes("/api/auth/logout"));
    expect(callers.map((f) => f.split("\\").join("/"))).toEqual(["src/components/app-shell.tsx"]);
    expect(read("src/app/verify/page.tsx")).toContain("await signOutToLogin()");
  });

  it("marks signed-in console pages no-store so back does not show cached data", () => {
    expect(read("src/middleware.ts")).toMatch(/Cache-Control", "private, no-store/);
  });
});
