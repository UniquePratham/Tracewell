import { z } from "zod";

const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1).optional(),
  DIRECT_URL: z.string().min(1).optional(),
  SETHU_API_BASE_URL: z
    .string()
    .url()
    .default("https://api.13-126-76-180.sslip.io"),
  SETHU_PUBLIC_NODE_URL: z
    .string()
    .url()
    .default("https://node.13-126-76-180.sslip.io"),
  SETHU_API_KEY: z.string().optional(),
  STORAGE_DRIVER: z.enum(["vultr", "local"]).default("local"),
  VULTR_S3_ENDPOINT: z.string().optional(),
  VULTR_S3_REGION: z.string().default("sgp1"),
  VULTR_S3_BUCKET: z.string().default("tracewell-evidence-private"),
  VULTR_S3_ACCESS_KEY: z.string().optional(),
  VULTR_S3_SECRET_KEY: z.string().optional(),
  SESSION_SECRET: z
    .string()
    .min(16)
    .default("tracewell-dev-session-secret-change-in-prod"),
  EVIDENCE_MASTER_KEY: z
    .string()
    .default(
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    ),
  CAPABILITY_SIGNING_SECRET: z
    .string()
    .min(16)
    .default("tracewell-dev-capability-secret-change-in-prod"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  ALLOW_SELF_REGISTRATION: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

/**
 * Secrets that must never fall back to a shipped default in production.
 * A default here is a published credential: anyone who reads the repo can
 * forge a session cookie or decrypt the evidence vault.
 */
const PRODUCTION_REQUIRED_SECRETS = [
  "SESSION_SECRET",
  "EVIDENCE_MASTER_KEY",
  "CAPABILITY_SIGNING_SECRET",
] as const;

const DEV_DEFAULT_SECRETS = new Set([
  "tracewell-dev-session-secret-change-in-prod",
  "tracewell-dev-capability-secret-change-in-prod",
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
]);

export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() must never be called in browser code");
  }
  if (!cachedEnv) {
    const parsed = serverEnvSchema.parse(process.env);

    if (process.env.NODE_ENV === "production") {
      const missing = PRODUCTION_REQUIRED_SECRETS.filter(
        (key) => !process.env[key] || DEV_DEFAULT_SECRETS.has(parsed[key])
      );
      if (missing.length > 0) {
        throw new Error(
          `Refusing to start: ${missing.join(", ")} must be set to a non-default value in production.`
        );
      }
    }

    cachedEnv = parsed;
  }
  return cachedEnv;
}

export function resetServerEnvCache(): void {
  cachedEnv = null;
}
