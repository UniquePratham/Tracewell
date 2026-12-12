import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SRC = join(process.cwd(), "src");

function read(rel: string): string {
  return readFileSync(join(SRC, rel), "utf8");
}

/**
 * These are regression guards for the auth surface. They read the source rather
 * than rendering, because the defect was a literal in a client component and a
 * missing branch in middleware — both invisible to a unit test of a helper.
 */
describe("Auth surface hardening", () => {
  it("never prefills a password on the sign-in form", () => {
    const login = read("app/login/page.tsx");
    // A non-empty initial value for the password state is a one-click login.
    const passwordState = login.match(
      /const \[password, setPassword\] = useState\(([^)]*)\)/
    );
    expect(passwordState).not.toBeNull();
    expect(passwordState![1].trim()).toBe('""');
  });

  it("does not contain the shared demo password anywhere in source", () => {
    const files = [
      "app/login/page.tsx",
      "app/register/page.tsx",
      "app/verify/page.tsx",
      "components/app-shell.tsx",
    ];
    for (const file of files) {
      expect(read(file)).not.toMatch(/TracewellDemo#/);
    }
  });

  it("redirects a signed-in operator away from /login and /register", () => {
    const middleware = read("middleware.ts");
    expect(middleware).toMatch(/AUTH_PAGES/);
    expect(middleware).toMatch(/["']\/login["']/);
    expect(middleware).toMatch(/["']\/register["']/);
    // The redirect must target the dashboard, not the page being blocked.
    expect(middleware).toMatch(/dashboardUrl\.pathname = ["']\/dashboard["']/);
  });

  it("verifies the session signature instead of trusting cookie presence", () => {
    const middleware = read("middleware.ts");
    expect(middleware).toMatch(/jwtVerify/);
    expect(middleware).toMatch(/hasValidSession/);
  });

  it("makes sign-up a pending request that grants no access until the organisation verifies it", () => {
    const register = read("app/api/auth/register/route.ts");
    // A kill switch still exists.
    expect(register).toMatch(/SIGNUP_REQUESTS_DISABLED/);
    expect(register).toMatch(/SELF_REGISTRATION_DISABLED/);
    // New accounts are inactive, PENDING, and never receive a session.
    expect(register).toMatch(/isActive: false/);
    expect(register).toMatch(/identityStatus: "PENDING"/);
    expect(register).not.toMatch(/signSessionToken/);
    expect(register).not.toMatch(/SESSION_COOKIE_NAME/);
    expect(register).toMatch(/serviceId/);
  });

  it("refuses privileged roles on self-registration", () => {
    const register = read("app/api/auth/register/route.ts");
    expect(register).toMatch(/PLATFORM_ADMIN/);
    expect(register).toMatch(/INDEPENDENT_VERIFIER/);
    expect(register).toMatch(/PRIVILEGED_ROLE_SELF_REGISTER_FORBIDDEN/);
  });

  it("does not let the public verification portal mint a session", () => {
    const verify = read("app/api/verify/route.ts");
    expect(verify).not.toMatch(/signSessionToken/);
    expect(verify).not.toMatch(/SESSION_COOKIE_NAME/);
    expect(verify).not.toMatch(/cookies\(\)/);
  });

  it("rejects a guessable sample code as a public verification reference", () => {
    const verify = read("app/api/verify/route.ts");
    expect(verify).toMatch(/twq_/);
    expect(verify).toMatch(/isOpaqueToken/);
    expect(verify).toMatch(/403/);
  });
});
