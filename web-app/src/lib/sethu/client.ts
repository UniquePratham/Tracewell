import { getServerEnv } from "@/lib/env";
import { SethuRateLimiter } from "./rate-limiter";
import type {
  DidRole,
  DidSubjectType,
  SethuApiErrorBody,
  SethuAssetCreateInput,
  SethuAssetHistoryResponse,
  SethuAssetRecord,
  SethuCredentialIssueInput,
  SethuCredentialRecord,
  SethuDidRecord,
  SethuHealthStatus,
  SethuIssuerStatus,
  SethuPresentationInput,
  SethuPresentationResponse,
  SethuProofBundleResponse,
  SethuSchemaRecord,
  SethuVerifyInput,
  SethuVerifyResponse,
} from "./types";

const MAX_BODY_BYTES = 256 * 1024;

export class SethuApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly detail?: unknown,
    public readonly retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "SethuApiError";
  }

  get isTransient(): boolean {
    return this.status === 429 || this.status >= 500;
  }

  get isPermanentClientError(): boolean {
    return (
      this.status >= 400 &&
      this.status < 500 &&
      this.status !== 429
    );
  }
}

export interface SethuClientOptions {
  baseUrl?: string;
  publicNodeUrl?: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
  rateLimiter?: SethuRateLimiter;
  maxRetries?: number;
  baseBackoffMs?: number;
}

export interface SethuHealthSnapshot {
  status: SethuHealthStatus;
  lastCheckedAt: string | null;
  retryAfterUntil: string | null;
  lastError: string | null;
  requestsLastMinute: number;
  apiKeyConfigured: boolean;
}

export class SethuClient {
  private readonly baseUrl: string;
  private readonly publicNodeUrl: string;
  private readonly apiKey: string | undefined;
  private readonly fetchImpl: typeof fetch;
  private readonly rateLimiter: SethuRateLimiter;
  private readonly maxRetries: number;
  private readonly baseBackoffMs: number;
  // Nothing is known until a real call has been made; never claim "OK" up front.
  private healthStatus: SethuHealthStatus = "NOT_CHECKED";
  private lastCheckedAt: Date | null = null;
  private lastError: string | null = null;

  constructor(options: SethuClientOptions = {}) {
    const env = options.baseUrl ? null : getServerEnv();
    this.baseUrl = (options.baseUrl ?? env!.SETHU_API_BASE_URL).replace(/\/$/, "");
    this.publicNodeUrl = (
      options.publicNodeUrl ?? env!.SETHU_PUBLIC_NODE_URL
    ).replace(/\/$/, "");
    this.apiKey = options.apiKey !== undefined ? options.apiKey : env?.SETHU_API_KEY;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.rateLimiter = options.rateLimiter ?? new SethuRateLimiter(50, 60_000);
    this.maxRetries = options.maxRetries ?? 3;
    this.baseBackoffMs = options.baseBackoffMs ?? 500;
  }

  getHealthSnapshot(): SethuHealthSnapshot {
    const paused = this.rateLimiter.getPausedUntil();
    return {
      status: paused ? "RATE_LIMITED" : this.healthStatus,
      lastCheckedAt: this.lastCheckedAt ? this.lastCheckedAt.toISOString() : null,
      retryAfterUntil: paused ? paused.toISOString() : null,
      lastError: this.lastError,
      requestsLastMinute: this.rateLimiter.getRequestsInWindow(),
      apiKeyConfigured: Boolean(this.apiKey && !this.apiKey.includes("replace_with")),
    };
  }

  private async request<T>(
    method: "GET" | "POST" | "PUT",
    path: string,
    opts: { body?: unknown; requireAuth?: boolean; timeoutMs?: number } = {}
  ): Promise<T> {
    const requireAuth = opts.requireAuth ?? true;
    if (requireAuth && !this.apiKey) {
      this.healthStatus = "DEGRADED";
      this.lastError = "SETHU_API_KEY is not configured";
      throw new SethuApiError(401, "API_KEY_MISSING", this.lastError);
    }

    let serializedBody: string | undefined;
    if (opts.body !== undefined) {
      serializedBody = JSON.stringify(opts.body);
      const byteLength = Buffer.byteLength(serializedBody, "utf8");
      if (byteLength > MAX_BODY_BYTES) {
        throw new SethuApiError(
          400,
          "BODY_TOO_LARGE",
          `Request body (${byteLength} bytes) exceeds Sethu 256 KiB limit`
        );
      }
    }

    let attempt = 0;
    while (true) {
      attempt += 1;
      await this.rateLimiter.acquire();

      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        opts.timeoutMs ?? 15_000
      );

      try {
        const headers: Record<string, string> = {};
        if (requireAuth && this.apiKey) {
          headers["Authorization"] = `Bearer ${this.apiKey}`;
        }
        if (serializedBody !== undefined) {
          headers["Content-Type"] = "application/json";
        }

        const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
          method,
          headers,
          body: serializedBody,
          signal: controller.signal,
        });

        this.lastCheckedAt = new Date();
        const text = await res.text();
        let parsed: unknown = null;
        if (text) {
          try {
            parsed = JSON.parse(text);
          } catch {
            parsed = { raw: text };
          }
        }

        if (res.ok) {
          this.healthStatus = "OK";
          this.lastError = null;
          return parsed as T;
        }

        const errBody = (parsed ?? {}) as SethuApiErrorBody;
        const code = errBody.error?.code ?? `HTTP_${res.status}`;
        const message =
          errBody.error?.message ?? `Sethu API responded with HTTP ${res.status}`;
        const retryAfterHeader = res.headers.get("retry-after");
        const retryAfterSec = retryAfterHeader
          ? Number.parseInt(retryAfterHeader, 10)
          : undefined;

        if (res.status === 429) {
          const waitSec = Number.isFinite(retryAfterSec) ? retryAfterSec! : 5;
          this.rateLimiter.pauseFor(waitSec);
          this.healthStatus = "RATE_LIMITED";
          this.lastError = message;
          const err = new SethuApiError(
            429,
            code,
            message,
            errBody.error?.detail,
            waitSec
          );
          if (attempt <= this.maxRetries) {
            await this.sleepWithJitter(waitSec * 1000);
            continue;
          }
          throw err;
        }

        if (res.status === 403 && code === "KEY_PAUSED") {
          this.healthStatus = "KEY_PAUSED";
          this.lastError = message;
          throw new SethuApiError(403, code, message, errBody.error?.detail);
        }

        if (res.status >= 500) {
          this.healthStatus = "DEGRADED";
          this.lastError = message;
          const err = new SethuApiError(
            res.status,
            code,
            message,
            errBody.error?.detail
          );
          if (attempt <= this.maxRetries) {
            await this.sleepWithJitter(
              this.baseBackoffMs * Math.pow(2, attempt - 1)
            );
            continue;
          }
          throw err;
        }

        throw new SethuApiError(
          res.status,
          code,
          message,
          errBody.error?.detail
        );
      } catch (err) {
        if (err instanceof SethuApiError) {
          throw err;
        }
        this.lastCheckedAt = new Date();
        this.healthStatus = "UNREACHABLE";
        this.lastError =
          err instanceof Error ? err.message : "Network error calling Sethu";
        if (attempt <= this.maxRetries) {
          await this.sleepWithJitter(
            this.baseBackoffMs * Math.pow(2, attempt - 1)
          );
          continue;
        }
        throw new SethuApiError(503, "SETHU_UNREACHABLE", this.lastError);
      } finally {
        clearTimeout(timeout);
      }
    }
  }

  private async sleepWithJitter(baseMs: number): Promise<void> {
    const jitter = Math.floor(Math.random() * Math.min(300, baseMs * 0.3));
    await new Promise((r) => setTimeout(r, baseMs + jitter));
  }

  async health(): Promise<{ status: string }> {
    return this.request("GET", "/health", { requireAuth: false, timeoutMs: 5000 });
  }

  async createDid(input: {
    subject_type: DidSubjectType;
    label: string;
    role: DidRole;
  }): Promise<SethuDidRecord> {
    return this.request("POST", "/v1/dids", { body: input });
  }

  async listDids(): Promise<{ dids: SethuDidRecord[] }> {
    return this.request("GET", "/v1/dids");
  }

  async getDid(did: string): Promise<Record<string, unknown>> {
    return this.request("GET", `/v1/dids/${encodeURIComponent(did)}`);
  }

  async resolveDid(did: string): Promise<Record<string, unknown>> {
    return this.request("GET", `/v1/resolve/${encodeURIComponent(did)}`, {
      requireAuth: false,
    });
  }

  async resolveDidFromPublicNode(did: string): Promise<Record<string, unknown>> {
    const res = await this.fetchImpl(
      `${this.publicNodeUrl}/1.0/identifiers/${encodeURIComponent(did)}`
    );
    if (!res.ok) {
      throw new SethuApiError(
        res.status,
        "PUBLIC_NODE_RESOLVE_FAILED",
        `Public node returned ${res.status}`
      );
    }
    return (await res.json()) as Record<string, unknown>;
  }

  async registerSchema(input: {
    schema_id: string;
    name: string;
    version: string;
    credential_type: string;
    author_did: string;
    json_schema: Record<string, unknown>;
    disclosable: string[];
  }): Promise<SethuSchemaRecord> {
    return this.request("POST", "/v1/schemas", { body: input });
  }

  async listSchemas(): Promise<{ schemas: SethuSchemaRecord[] }> {
    return this.request("GET", "/v1/schemas");
  }

  async listApprovedSchemas(): Promise<{ schemas: SethuSchemaRecord[] }> {
    return this.request("GET", "/v1/schemas/approved");
  }

  async getSchema(schemaId: string): Promise<SethuSchemaRecord> {
    return this.request("GET", `/v1/schemas/${encodeURIComponent(schemaId)}`);
  }

  async requestIssuer(input: {
    issuer_did: string;
    schema_id: string;
  }): Promise<SethuIssuerStatus> {
    return this.request("POST", "/v1/issuers", { body: input });
  }

  async getIssuerStatus(
    issuerDid: string,
    schemaId: string
  ): Promise<SethuIssuerStatus> {
    return this.request(
      "GET",
      `/v1/issuers/${encodeURIComponent(issuerDid)}/schemas/${encodeURIComponent(schemaId)}`
    );
  }

  async registerAsset(input: SethuAssetCreateInput): Promise<SethuAssetRecord> {
    try {
      return await this.request<SethuAssetRecord>("POST", "/v1/assets", {
        body: input,
      });
    } catch (err) {
      if (err instanceof SethuApiError && err.isTransient) {
        // Read-before-retry: a 502/timeout write may still have committed on chain.
        try {
          return await this.getAsset(input.asset_id);
        } catch {
          throw err;
        }
      }
      throw err;
    }
  }

  async getAsset(assetId: string): Promise<SethuAssetRecord> {
    return this.request("GET", `/v1/assets/${encodeURIComponent(assetId)}`);
  }

  async transferAsset(
    assetId: string,
    input: { new_owner_did: string; expected_owner_did?: string }
  ): Promise<SethuAssetRecord> {
    try {
      return await this.request<SethuAssetRecord>(
        "POST",
        `/v1/assets/${encodeURIComponent(assetId)}/transfer`,
        { body: input }
      );
    } catch (err) {
      if (err instanceof SethuApiError && err.isTransient) {
        try {
          const current = await this.getAsset(assetId);
          if ((current.current_owner_id ?? current.owner_did) === input.new_owner_did) {
            return current;
          }
        } catch {
          // ignore read error and surface original error
        }
      }
      throw err;
    }
  }

  async getAssetHistory(assetId: string): Promise<SethuAssetHistoryResponse> {
    return this.request(
      "GET",
      `/v1/assets/${encodeURIComponent(assetId)}/history`
    );
  }

  async getAssetProofBundle(
    assetId: string
  ): Promise<SethuProofBundleResponse> {
    return this.request(
      "GET",
      `/v1/assets/${encodeURIComponent(assetId)}/proof-bundle`
    );
  }

  async issueCredential(
    input: SethuCredentialIssueInput
  ): Promise<SethuCredentialRecord> {
    return this.request("POST", "/v1/credentials", { body: input });
  }

  async listCredentials(params: {
    role: "issued" | "held";
    did?: string;
  }): Promise<{ credentials: SethuCredentialRecord[] }> {
    const qs = new URLSearchParams({ role: params.role });
    if (params.did) qs.set("did", params.did);
    return this.request("GET", `/v1/credentials?${qs.toString()}`);
  }

  async getCredential(credentialId: string): Promise<SethuCredentialRecord> {
    return this.request(
      "GET",
      `/v1/credentials/${encodeURIComponent(credentialId)}`
    );
  }

  async exportCredential(
    credentialId: string
  ): Promise<Record<string, unknown>> {
    return this.request(
      "GET",
      `/v1/credentials/${encodeURIComponent(credentialId)}/export`
    );
  }

  async getCredentialStatus(
    credentialId: string
  ): Promise<Record<string, unknown>> {
    return this.request(
      "GET",
      `/v1/credentials/${encodeURIComponent(credentialId)}/status`
    );
  }

  async revokeCredential(
    credentialId: string
  ): Promise<Record<string, unknown>> {
    return this.request(
      "POST",
      `/v1/credentials/${encodeURIComponent(credentialId)}/revoke`
    );
  }

  async suspendCredential(
    credentialId: string
  ): Promise<Record<string, unknown>> {
    return this.request(
      "POST",
      `/v1/credentials/${encodeURIComponent(credentialId)}/suspend`
    );
  }

  async reinstateCredential(
    credentialId: string
  ): Promise<Record<string, unknown>> {
    return this.request(
      "POST",
      `/v1/credentials/${encodeURIComponent(credentialId)}/reinstate`
    );
  }

  async createPresentation(
    input: SethuPresentationInput
  ): Promise<SethuPresentationResponse> {
    return this.request("POST", "/v1/presentations", { body: input });
  }

  async verifyCredential(
    input: SethuVerifyInput
  ): Promise<SethuVerifyResponse> {
    return this.request("POST", "/v1/verify", {
      body: input,
      requireAuth: false,
    });
  }
}

let sharedSethuClient: SethuClient | null = null;

export function getSethuClient(): SethuClient {
  if (!sharedSethuClient) {
    sharedSethuClient = new SethuClient();
  }
  return sharedSethuClient;
}
