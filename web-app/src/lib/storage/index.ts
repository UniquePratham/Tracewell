import path from "node:path";
import { getServerEnv } from "@/lib/env";
import { LocalEncryptedVaultProvider } from "./local-vault";
import { VultrObjectStorageProvider } from "./vultr-s3";
import type { StorageProvider } from "./types";

let cachedProvider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (cachedProvider) return cachedProvider;
  const env = getServerEnv();
  if (
    env.STORAGE_DRIVER === "vultr" &&
    env.VULTR_S3_ENDPOINT &&
    env.VULTR_S3_ACCESS_KEY &&
    env.VULTR_S3_SECRET_KEY
  ) {
    cachedProvider = new VultrObjectStorageProvider({
      endpoint: env.VULTR_S3_ENDPOINT,
      region: env.VULTR_S3_REGION,
      bucket: env.VULTR_S3_BUCKET,
      accessKeyId: env.VULTR_S3_ACCESS_KEY,
      secretAccessKey: env.VULTR_S3_SECRET_KEY,
      masterKey: env.EVIDENCE_MASTER_KEY,
    });
    return cachedProvider;
  }

  cachedProvider = new LocalEncryptedVaultProvider(
    path.resolve(process.cwd(), "local-vault"),
    env.EVIDENCE_MASTER_KEY
  );
  return cachedProvider;
}
