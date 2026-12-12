import crypto from "node:crypto";

export function sha256Hex(input: Buffer | string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function toSethuHash(input: Buffer | string): string {
  return `0x${sha256Hex(input)}`;
}

export function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (value !== null && typeof value === "object") {
    if (value instanceof Date) {
      return value.toISOString();
    }
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) {
        sorted[key] = canonicalizeValue(v);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalJsonStringify(value: unknown): string {
  return JSON.stringify(canonicalizeValue(value));
}

export function hashCanonicalJson(value: unknown): string {
  return sha256Hex(canonicalJsonStringify(value));
}

export function hashCanonicalJsonSethu(value: unknown): string {
  return `0x${hashCanonicalJson(value)}`;
}

function normalizeAesKey(masterKey: string): Buffer {
  if (/^[0-9a-fA-F]{64}$/.test(masterKey)) {
    return Buffer.from(masterKey, "hex");
  }
  return crypto.createHash("sha256").update(masterKey).digest();
}

export function encryptBuffer(
  plaintext: Buffer,
  masterKey: string
): { ciphertext: Buffer; ivHex: string; tagHex: string } {
  const key = normalizeAesKey(masterKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext,
    ivHex: iv.toString("hex"),
    tagHex: tag.toString("hex"),
  };
}

export function decryptBuffer(
  ciphertext: Buffer,
  ivHex: string,
  tagHex: string,
  masterKey: string
): Buffer {
  const key = normalizeAesKey(masterKey);
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function generateOpaqueToken(prefix: string, byteLength = 16): string {
  const randomPart = crypto.randomBytes(byteLength).toString("base64url");
  return `${prefix}_${randomPart}`;
}

export interface CapabilityPayload {
  sub: string;
  userId?: string;
  exp: number;
}

export function signCapabilityToken(
  payload: Omit<CapabilityPayload, "exp">,
  secret: string,
  ttlSeconds = 180
): string {
  const fullPayload: CapabilityPayload = {
    sub: payload.sub,
    userId: payload.userId,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyCapabilityToken<T extends CapabilityPayload>(
  token: string,
  secret: string
): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }
  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as T;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}
