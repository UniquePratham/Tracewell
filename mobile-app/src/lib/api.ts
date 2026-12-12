import * as SecureStore from "expo-secure-store";

/**
 * API base URL.
 *
 * The app is a client of the TRACEWELL web API, so it needs an address to call.
 * It is read from `EXPO_PUBLIC_API_BASE` at build time (see `.env.example`).
 *
 * Set it in `.env` before starting the app:
 *   EXPO_PUBLIC_API_BASE=http://192.168.1.20:3000
 * A phone cannot reach `localhost` — use the machine's LAN address.
 *
 * There is deliberately no production fallback: the hosted demo instance has
 * been taken down, so a missing value is a configuration error rather than a
 * silent request to a dead host.
 */
const FALLBACK_API_BASE = "http://localhost:3000";

export const API_BASE = (
  process.env.EXPO_PUBLIC_API_BASE ?? FALLBACK_API_BASE
).replace(/\/$/, "");

/** True when the app is pointed at a non-default host. */
export const IS_CUSTOM_API = API_BASE !== FALLBACK_API_BASE;

const COOKIE_KEY = "tracewell.session";

/**
 * React Native has no cookie jar, so the session cookie is captured from the
 * login response and replayed as a header on every request.
 */
let sessionCookie: string | null = null;

export async function loadStoredSession(): Promise<boolean> {
  try {
    const saved = await SecureStore.getItemAsync(COOKIE_KEY);
    sessionCookie = saved ?? null;
    return Boolean(saved);
  } catch {
    return false;
  }
}

async function persistCookie(setCookie: string | null) {
  if (!setCookie) return;
  const pair = setCookie.split(";")[0]?.trim();
  if (!pair) return;
  sessionCookie = pair;
  await SecureStore.setItemAsync(COOKIE_KEY, pair).catch(() => null);
}

export async function clearSession() {
  sessionCookie = null;
  await SecureStore.deleteItemAsync(COOKIE_KEY).catch(() => null);
}

/** The rule the Error Prevention Engine fired, as the web shows it. */
export interface BlockedRule {
  whyBlocked?: string;
  howToResolve?: string;
  context?: { missingEvidenceTypes?: string[] };
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** The blocked-rule explanation the API returns with a 4xx, if any. */
  get rule(): BlockedRule | undefined {
    return (this.body as { rule?: BlockedRule } | undefined)?.rule;
  }
}

/** Formats an API failure the way the web does: error, why, resolution. */
export function describeError(err: unknown, fallback: string): {
  title: string;
  whyBlocked?: string;
  howToResolve?: string;
  missingEvidenceTypes?: string[];
} {
  if (err instanceof ApiError) {
    return {
      title: err.message,
      whyBlocked: err.rule?.whyBlocked,
      howToResolve: err.rule?.howToResolve,
      missingEvidenceTypes: err.rule?.context?.missingEvidenceTypes,
    };
  }
  return { title: err instanceof Error ? err.message : fallback };
}

/** A fresh key per submission, so a double tap replays instead of repeating. */
export function idempotencyKey(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Called when a signed-in request comes back 401, so an expired session
 * returns the operator to sign in instead of leaving empty screens.
 */
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  /** JSON-serialisable body, or a FormData for multipart uploads. */
  body?: unknown;
  headers?: Record<string, string>;
  /** Skip the session header (login, public verification). */
  anonymous?: boolean;
  timeoutMs?: number;
}

export async function api<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const {
    method = "GET",
    body,
    anonymous = false,
    timeoutMs = 20000,
    headers: extraHeaders,
  } = options;

  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const headers: Record<string, string> = { Accept: "application/json", ...extraHeaders };
  // A multipart body sets its own Content-Type with the boundary.
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  if (!anonymous && sessionCookie) headers.Cookie = sessionCookie;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : isForm
            ? (body as FormData)
            : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    const message =
      err instanceof Error && err.name === "AbortError"
        ? "The request timed out. Check your connection."
        : "Could not reach the server. Check your connection.";
    throw new ApiError(0, message);
  }
  clearTimeout(timer);

  const setCookie = res.headers.get("set-cookie");
  if (setCookie) await persistCookie(setCookie);

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }
  }

  if (!res.ok) {
    if (res.status === 401 && !anonymous && onUnauthorized) onUnauthorized();
    const message =
      (parsed as { error?: string } | null)?.error ??
      `Request failed with HTTP ${res.status}`;
    throw new ApiError(res.status, message, parsed);
  }

  return parsed as T;
}

/** True when a stored session exists. The server is the real authority. */
export function hasSession(): boolean {
  return Boolean(sessionCookie);
}
