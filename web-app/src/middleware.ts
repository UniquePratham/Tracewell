import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE_NAME = "tracewell_session";

/**
 * Routes that require a session. Authorisation is still enforced server-side in
 * every route handler; this only spares a signed-out visitor from landing on an
 * empty console shell.
 */
const PROTECTED_PREFIXES = [
  "/dashboard",
  "/samples",
  "/transfers",
  "/scan",
  "/evidence",
  "/testing",
  "/incidents",
  "/lineage",
  "/credentials",
  "/admin",
  "/settings",
  "/profile",
  "/approvals",
];

/** Pages that make no sense once a session exists. */
const AUTH_PAGES = ["/login", "/register"];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Verifies the session cookie's signature and expiry. A cookie that merely
 * exists is not a session: an expired or forged token must be treated as
 * signed out, otherwise the shell renders for an unauthenticated visitor.
 */
async function hasValidSession(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return false;

  const secret = process.env.SESSION_SECRET;
  if (!secret) return false;

  try {
    await jwtVerify(token, new TextEncoder().encode(secret));
    return true;
  } catch {
    return false;
  }
}

/** True when the path holds a "%" sequence that cannot be decoded. */
function hasMalformedEncoding(pathname: string): boolean {
  if (!pathname.includes("%")) return false;
  try {
    decodeURIComponent(pathname);
    return false;
  } catch {
    return true;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // A sample link with a broken "%" sequence (a half-typed or truncated code)
  // gets the friendly not-found page instead of a bare "Bad Request".
  if (hasMalformedEncoding(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/sample-link-not-found";
    url.search = "";
    return NextResponse.redirect(url);
  }
  const authenticated = await hasValidSession(request);

  // A signed-in operator should never see the sign-in or sign-up form again.
  if (authenticated && AUTH_PAGES.includes(pathname)) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    return NextResponse.redirect(dashboardUrl);
  }

  if (!matchesPrefix(pathname, PROTECTED_PREFIXES)) {
    return NextResponse.next();
  }

  if (authenticated) {
    // Signed-in console pages are never stored, so after sign-out the back
    // button reloads them through this check instead of showing cached data.
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    return response;
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", `${pathname}${search}`);

  const response = NextResponse.redirect(loginUrl);
  // Drop a stale or forged cookie so the browser stops presenting it.
  if (request.cookies.get(SESSION_COOKIE_NAME)) {
    response.cookies.delete(SESSION_COOKIE_NAME);
  }
  return response;
}

export const config = {
  matcher: [
    "/login",
    "/register",
    "/dashboard/:path*",
    "/samples/:path*",
    "/transfers/:path*",
    "/scan/:path*",
    "/evidence/:path*",
    "/testing/:path*",
    "/incidents/:path*",
    "/lineage/:path*",
    "/credentials/:path*",
    "/admin/:path*",
    "/settings/:path*",
    "/profile/:path*",
    "/approvals/:path*",
  ],
};
