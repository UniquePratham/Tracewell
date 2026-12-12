import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  sha256Hex,
  signCapabilityToken,
  verifyCapabilityToken,
} from "@/lib/crypto";
import { LocalEncryptedVaultProvider } from "@/lib/storage/local-vault";
import { VultrObjectStorageProvider } from "@/lib/storage/vultr-s3";

const s3Mocks = vi.hoisted(() => {
  const sendMock = vi.fn();
  const s3ClientCtorMock = vi.fn(() => ({ send: sendMock }));
  return { sendMock, s3ClientCtorMock };
});

vi.mock("@aws-sdk/client-s3", () => {
  class PutObjectCommand {
    readonly input: Record<string, unknown>;
    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }
  class GetObjectCommand {
    readonly input: Record<string, unknown>;
    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }
  class DeleteObjectCommand {
    readonly input: Record<string, unknown>;
    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }
  return {
    S3Client: s3Mocks.s3ClientCtorMock,
    PutObjectCommand,
    GetObjectCommand,
    DeleteObjectCommand,
  };
});

const MASTER_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("LocalEncryptedVaultProvider", () => {
  let tempDir: string;

  afterAll(async () => {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it("encrypts, stores, decrypts, and verifies SHA-256 roundtrip", async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "tracewell-vault-"));
    const vault = new LocalEncryptedVaultProvider(tempDir, MASTER_KEY);
    const plaintext = Buffer.from("TRACEWELL-CHAIN-OF-CUSTODY-SEAL-PHOTO-BYTES");
    const storageKey = "samples/smp-001/seal-evidence.enc";

    const stored = await vault.putEncrypted(
      storageKey,
      plaintext,
      "image/png"
    );

    expect(stored.driver).toBe("local");
    expect(stored.storageKey).toBe(storageKey);
    expect(stored.byteSize).toBe(plaintext.byteLength);
    expect(stored.plaintextSha256).toBe(sha256Hex(plaintext));
    expect(stored.sethuMediaHash).toBe(`0x${stored.plaintextSha256}`);
    expect(stored.ivHex).toHaveLength(24);
    expect(stored.tagHex).toHaveLength(32);

    const encryptedOnDisk = await fs.readFile(path.join(tempDir, storageKey));
    expect(encryptedOnDisk.equals(plaintext)).toBe(false);

    const decrypted = await vault.getDecrypted(
      stored.storageKey,
      stored.ivHex,
      stored.tagHex
    );
    expect(decrypted.equals(plaintext)).toBe(true);
    expect(sha256Hex(decrypted)).toBe(stored.plaintextSha256);

    await vault.deleteObject(storageKey);
    await expect(
      fs.access(path.join(tempDir, storageKey))
    ).rejects.toThrow();
  });

  it("rejects path traversal storage keys", async () => {
    const baseDir = tempDir ?? path.join(os.tmpdir(), "tracewell-vault-trav");
    const vault = new LocalEncryptedVaultProvider(baseDir, MASTER_KEY);
    const payload = Buffer.from("secret");

    await expect(
      vault.putEncrypted("../escape.enc", payload, "text/plain")
    ).rejects.toThrow("Invalid storage key path");

    await expect(
      vault.putEncrypted("samples/../../escape.enc", payload, "text/plain")
    ).rejects.toThrow("Invalid storage key path");

    await expect(
      vault.getDecrypted("../../etc/passwd", "00".repeat(12), "00".repeat(16))
    ).rejects.toThrow("Invalid storage key path");

    await expect(vault.deleteObject("../escape.enc")).rejects.toThrow(
      "Invalid storage key path"
    );
  });
});

describe("VultrObjectStorageProvider", () => {
  beforeEach(() => {
    s3Mocks.sendMock.mockReset();
    s3Mocks.s3ClientCtorMock.mockClear();
  });

  it("configures sgp1 endpoint, uploads with private ACL and octet-stream, and decrypts roundtrip", async () => {
    const provider = new VultrObjectStorageProvider({
      endpoint: "sgp1.vultrobjects.com",
      region: "sgp1",
      bucket: "tracewell-evidence-private",
      accessKeyId: "test-access-key",
      secretAccessKey: "test-secret-key",
      masterKey: MASTER_KEY,
    });

    expect(s3Mocks.s3ClientCtorMock).toHaveBeenCalledWith({
      region: "sgp1",
      endpoint: "https://sgp1.vultrobjects.com",
      forcePathStyle: false,
      credentials: {
        accessKeyId: "test-access-key",
        secretAccessKey: "test-secret-key",
      },
    });

    let uploadedCiphertext: Buffer | undefined;
    s3Mocks.sendMock.mockImplementationOnce(async (command: { input: Record<string, unknown> }) => {
      uploadedCiphertext = command.input.Body as Buffer;
      return {};
    });

    const plaintext = Buffer.from("Calibration report PDF binary content");
    const stored = await provider.putEncrypted(
      "samples/smp-002/calibration.enc",
      plaintext,
      "application/pdf"
    );

    expect(s3Mocks.sendMock).toHaveBeenCalledTimes(1);
    const putCommand = s3Mocks.sendMock.mock.calls[0]?.[0] as {
      input: Record<string, unknown>;
    };
    expect(putCommand.input.Bucket).toBe("tracewell-evidence-private");
    expect(putCommand.input.Key).toBe("samples/smp-002/calibration.enc");
    expect(putCommand.input.ACL).toBe("private");
    expect(putCommand.input.ContentType).toBe("application/octet-stream");
    expect(putCommand.input.Metadata).toEqual({
      "original-content-type": "application/pdf",
      "plaintext-sha256": sha256Hex(plaintext),
    });
    expect(uploadedCiphertext).toBeInstanceOf(Buffer);
    expect(uploadedCiphertext!.equals(plaintext)).toBe(false);

    s3Mocks.sendMock.mockImplementationOnce(async () => ({
      Body: {
        transformToByteArray: async () => new Uint8Array(uploadedCiphertext!),
      },
    }));

    const decrypted = await provider.getDecrypted(
      stored.storageKey,
      stored.ivHex,
      stored.tagHex
    );
    expect(decrypted.equals(plaintext)).toBe(true);
    expect(sha256Hex(decrypted)).toBe(stored.plaintextSha256);
  });
});

describe("Capability tokens", () => {
  const secret = "capability-test-secret-32-chars-minimum";

  it("signs and verifies valid capability tokens", () => {
    const token = signCapabilityToken(
      { sub: "ev_123", userId: "usr_456" },
      secret,
      180
    );
    const payload = verifyCapabilityToken(token, secret);

    expect(payload).not.toBeNull();
    expect(payload?.sub).toBe("ev_123");
    expect(payload?.userId).toBe("usr_456");
    expect(payload?.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  it("rejects tampered tokens, wrong secrets, malformed tokens, and expired tokens", () => {
    const token = signCapabilityToken(
      { sub: "ev_123", userId: "usr_456" },
      secret,
      180
    );

    expect(verifyCapabilityToken(token, "wrong-secret-value-123456")).toBeNull();

    const [encoded, sig] = token.split(".");
    const tamperedSig =
      (sig[0] === "A" ? "B" : "A") + sig.slice(1);
    expect(verifyCapabilityToken(`${encoded}.${tamperedSig}`, secret)).toBeNull();

    const tamperedPayload = Buffer.from(
      JSON.stringify({ sub: "ev_999", userId: "usr_456", exp: 9999999999 })
    ).toString("base64url");
    expect(verifyCapabilityToken(`${tamperedPayload}.${sig}`, secret)).toBeNull();

    expect(verifyCapabilityToken("not-a-valid-token", secret)).toBeNull();
    expect(verifyCapabilityToken("a.b.c", secret)).toBeNull();

    const expiredToken = signCapabilityToken(
      { sub: "ev_123", userId: "usr_456" },
      secret,
      -5
    );
    expect(verifyCapabilityToken(expiredToken, secret)).toBeNull();
  });
});
