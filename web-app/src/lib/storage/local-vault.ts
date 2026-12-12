import fs from "node:fs/promises";
import path from "node:path";
import { decryptBuffer, encryptBuffer, sha256Hex } from "@/lib/crypto";
import type { StorageProvider, StoredObjectResult } from "./types";

export class LocalEncryptedVaultProvider implements StorageProvider {
  readonly driver = "local" as const;

  constructor(
    private readonly baseDir: string,
    private readonly masterKey: string
  ) {}

  private resolveSafePath(storageKey: string): string {
    const cleanKey = storageKey.replace(/^\/+/, "");
    const resolved = path.resolve(this.baseDir, cleanKey);
    const root = path.resolve(this.baseDir);
    if (!resolved.startsWith(root + path.sep) && resolved !== root) {
      throw new Error("Invalid storage key path");
    }
    return resolved;
  }

  async putEncrypted(
    storageKey: string,
    plaintext: Buffer,
    _contentType: string
  ): Promise<StoredObjectResult> {
    const plaintextSha256 = sha256Hex(plaintext);
    const { ciphertext, ivHex, tagHex } = encryptBuffer(
      plaintext,
      this.masterKey
    );
    const targetPath = this.resolveSafePath(storageKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, ciphertext);

    return {
      driver: "local",
      storageKey,
      ivHex,
      tagHex,
      plaintextSha256,
      sethuMediaHash: `0x${plaintextSha256}`,
      byteSize: plaintext.byteLength,
    };
  }

  async getDecrypted(
    storageKey: string,
    ivHex: string,
    tagHex: string
  ): Promise<Buffer> {
    const targetPath = this.resolveSafePath(storageKey);
    const ciphertext = await fs.readFile(targetPath);
    return decryptBuffer(ciphertext, ivHex, tagHex, this.masterKey);
  }

  async deleteObject(storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(storageKey);
    await fs.rm(targetPath, { force: true });
  }
}
