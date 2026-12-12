import { afterEach, describe, expect, it, vi } from "vitest";
import { SethuApiError, SethuClient } from "@/lib/sethu/client";

function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {}
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

function getHeader(
  headers: HeadersInit | undefined,
  name: string
): string | undefined {
  if (!headers) return undefined;
  if (headers instanceof Headers) {
    return headers.get(name) ?? undefined;
  }
  if (Array.isArray(headers)) {
    const found = headers.find(
      ([k]) => k.toLowerCase() === name.toLowerCase()
    );
    return found?.[1];
  }
  const key = Object.keys(headers).find(
    (k) => k.toLowerCase() === name.toLowerCase()
  );
  return key ? headers[key] : undefined;
}

describe("SethuClient", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("handles health, createDid, registerAsset, issueCredential, and verifyCredential with expected auth headers", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (method === "GET" && url.endsWith("/health")) {
        return jsonResponse({ status: "ok" });
      }
      if (method === "POST" && url.endsWith("/v1/dids")) {
        return jsonResponse({
          did: "did:sethu:org:hospital-a",
          subject_type: "Organization",
          label: "Hospital A",
          role: "issuer",
          status: "active",
        });
      }
      if (method === "POST" && url.endsWith("/v1/assets")) {
        return jsonResponse({
          asset_id: "sample-001",
          creator_did: "did:sethu:org:hospital-a",
          owner_did: "did:sethu:org:hospital-a",
          metadata_hash: "sha256:meta",
          media_hash: "sha256:media",
          tx_hash: "0xabc123",
        });
      }
      if (method === "POST" && url.endsWith("/v1/credentials")) {
        return jsonResponse({
          credential_id: "cred-001",
          format: "dc+sd-jwt",
          credential: "eyJhbGciOiJFZERTQSJ9.payload.sig~",
          status: "issued",
        });
      }
      if (method === "POST" && url.endsWith("/v1/verify")) {
        return jsonResponse({
          valid: true,
          revealed_claims: { sample_code: "TW-001" },
          checks: { signature: true, revocation: "active" },
        });
      }

      return jsonResponse({ error: { code: "NOT_FOUND" } }, { status: 404 });
    });

    const client = new SethuClient({
      baseUrl: "https://sethu.mock",
      publicNodeUrl: "https://node.mock",
      apiKey: "sethu-test-api-key",
      fetchImpl: fetchMock,
      baseBackoffMs: 1,
    });

    const health = await client.health();
    expect(health).toEqual({ status: "ok" });
    expect(getHeader(fetchMock.mock.calls[0]?.[1]?.headers, "Authorization")).toBeUndefined();

    const did = await client.createDid({
      subject_type: "Organization",
      label: "Hospital A",
      role: "issuer",
    });
    expect(did.did).toBe("did:sethu:org:hospital-a");
    expect(getHeader(fetchMock.mock.calls[1]?.[1]?.headers, "Authorization")).toBe(
      "Bearer sethu-test-api-key"
    );

    const asset = await client.registerAsset({
      asset_id: "sample-001",
      creator_did: "did:sethu:org:hospital-a",
      metadata_hash: "sha256:meta",
      media_hash: "sha256:media",
    });
    expect(asset.asset_id).toBe("sample-001");
    expect(getHeader(fetchMock.mock.calls[2]?.[1]?.headers, "Authorization")).toBe(
      "Bearer sethu-test-api-key"
    );

    const cred = await client.issueCredential({
      issuer_did: "did:sethu:org:hospital-a",
      schema_id: "schema:sample:v1",
      holder_did: "did:sethu:org:lab-b",
      claims: { sample_code: "TW-001" },
    });
    expect(cred.credential_id).toBe("cred-001");
    expect(getHeader(fetchMock.mock.calls[3]?.[1]?.headers, "Authorization")).toBe(
      "Bearer sethu-test-api-key"
    );

    const verify = await client.verifyCredential({
      credential: "eyJhbGciOiJFZERTQSJ9.payload.sig~",
      nonce: "nonce-123",
      audience: "did:sethu:verifier:1",
    });
    expect(verify.valid).toBe(true);
    expect(verify.revealed_claims).toEqual({ sample_code: "TW-001" });
    expect(getHeader(fetchMock.mock.calls[4]?.[1]?.headers, "Authorization")).toBeUndefined();

    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(client.getHealthSnapshot().status).toBe("OK");
  });

  it("rejects request payloads exceeding 256 KiB with SethuApiError BODY_TOO_LARGE", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new SethuClient({
      baseUrl: "https://sethu.mock",
      publicNodeUrl: "https://node.mock",
      apiKey: "sethu-test-api-key",
      fetchImpl: fetchMock,
    });

    const oversizedClaims = {
      blob: "a".repeat(256 * 1024 + 100),
    };

    await expect(
      client.issueCredential({
        issuer_did: "did:sethu:org:issuer",
        schema_id: "schema:v1",
        holder_did: "did:sethu:org:holder",
        claims: oversizedClaims,
      })
    ).rejects.toMatchObject({
      name: "SethuApiError",
      status: 400,
      code: "BODY_TOO_LARGE",
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("handles 429 RATE_LIMITED with Retry-After: 1 by updating health snapshot and retrying cleanly", async () => {
    vi.useFakeTimers();

    let callCount = 0;
    const fetchMock = vi.fn<typeof fetch>(async () => {
      callCount += 1;
      if (callCount === 1) {
        return jsonResponse(
          { error: { code: "RATE_LIMITED", message: "Slow down" } },
          { status: 429, headers: { "Retry-After": "1" } }
        );
      }
      return jsonResponse({ status: "ok" });
    });

    const client = new SethuClient({
      baseUrl: "https://sethu.mock",
      publicNodeUrl: "https://node.mock",
      apiKey: "sethu-test-api-key",
      fetchImpl: fetchMock,
      maxRetries: 2,
      baseBackoffMs: 1,
    });

    const pending = client.health();

    // Let the first fetch resolve and pause the rate limiter.
    await vi.advanceTimersByTimeAsync(1);
    const midSnapshot = client.getHealthSnapshot();
    expect(midSnapshot.status).toBe("RATE_LIMITED");
    expect(midSnapshot.retryAfterUntil).not.toBeNull();
    expect(midSnapshot.lastError).toBe("Slow down");

    // Advance past Retry-After (1s + up to 300ms jitter) for the retry to execute.
    await vi.advanceTimersByTimeAsync(1500);

    const result = await pending;
    expect(result).toEqual({ status: "ok" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(client.getHealthSnapshot().status).toBe("OK");
  });

  it("performs read-before-retry on 502 CHAIN_UNAVAILABLE during registerAsset and returns committed asset", async () => {
    const committedAsset = {
      asset_id: "asset-502-committed",
      creator_did: "did:sethu:org:hospital-a",
      owner_did: "did:sethu:org:hospital-a",
      metadata_hash: "sha256:meta-502",
      media_hash: "sha256:media-502",
      tx_hash: "0xcommitted502",
    };

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (method === "POST" && url.endsWith("/v1/assets")) {
        return jsonResponse(
          {
            error: {
              code: "CHAIN_UNAVAILABLE",
              message: "Gateway timeout after commit",
            },
          },
          { status: 502 }
        );
      }

      if (method === "GET" && url.endsWith("/v1/assets/asset-502-committed")) {
        return jsonResponse(committedAsset);
      }

      return jsonResponse({ error: { code: "UNEXPECTED" } }, { status: 500 });
    });

    const client = new SethuClient({
      baseUrl: "https://sethu.mock",
      publicNodeUrl: "https://node.mock",
      apiKey: "sethu-test-api-key",
      fetchImpl: fetchMock,
      maxRetries: 0,
      baseBackoffMs: 1,
    });

    const result = await client.registerAsset({
      asset_id: "asset-502-committed",
      creator_did: "did:sethu:org:hospital-a",
      metadata_hash: "sha256:meta-502",
      media_hash: "sha256:media-502",
    });

    expect(result).toEqual(committedAsset);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("POST");
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("GET");
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      "/v1/assets/asset-502-committed"
    );
  });

  it("fails immediately without retries on 403 KEY_PAUSED and sets snapshot status to KEY_PAUSED", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(
        {
          error: {
            code: "KEY_PAUSED",
            message: "API key has been paused by operator",
          },
        },
        { status: 403 }
      )
    );

    const client = new SethuClient({
      baseUrl: "https://sethu.mock",
      publicNodeUrl: "https://node.mock",
      apiKey: "sethu-test-api-key",
      fetchImpl: fetchMock,
      maxRetries: 3,
      baseBackoffMs: 1,
    });

    await expect(
      client.createDid({
        subject_type: "Organization",
        label: "Lab X",
        role: "holder",
      })
    ).rejects.toThrowError(SethuApiError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const snapshot = client.getHealthSnapshot();
    expect(snapshot.status).toBe("KEY_PAUSED");
    expect(snapshot.lastError).toBe("API key has been paused by operator");
  });
});
