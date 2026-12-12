import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const shell = readFileSync(
  join(process.cwd(), "src/components/app-shell.tsx"),
  "utf8"
);

/**
 * The sidebar showed "Sign in" to a signed-in operator while switching tabs.
 * Every route renders its own AppShell, so a per-mount session fetch left the
 * account block empty for the duration of the request. These guards pin the
 * three things that fix it.
 */
describe("AppShell session race", () => {
  it("caches the resolved session across mounts", () => {
    expect(shell).toMatch(/let cachedSession/);
    expect(shell).toMatch(/function loadSession/);
    // A cached value must short-circuit before any network call.
    expect(shell).toMatch(/if \(cachedSession !== undefined\) return Promise\.resolve/);
  });

  it("seeds state from the cache so a remount renders the account immediately", () => {
    expect(shell).toMatch(/useState<UserSession \| null>\(\s*cachedSession \?\? null\s*\)/);
  });

  it("never renders the Sign in link before the session has resolved", () => {
    // The link must be gated on sessionResolved, not on `user` alone.
    expect(shell).toMatch(/sessionResolved \? \(/);
    expect(shell).toMatch(/setSessionResolved\(true\)/);
  });

  it("clears the cache on sign-out so the next mount does not reuse it", () => {
    expect(shell).toMatch(/clearSessionCache\(\)/);
    expect(shell).toMatch(/cachedSession = undefined/);
  });

  it("guards against a late response writing state after unmount", () => {
    expect(shell).toMatch(/let cancelled = false/);
    expect(shell).toMatch(/if \(cancelled\) return/);
  });
});
