import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { decryptBuffer, encryptBuffer, sha256Hex } from "@/lib/crypto";
import type { StorageProvider, StoredObjectResult } from "./types";

export interface VultrS3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  masterKey: string;
}

export class VultrObjectStorageProvider implements StorageProvider {
  readonly driver = "vultr" as const;
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly masterKey: string;

  constructor(config: VultrS3Config) {
    this.bucket = config.bucket;
    this.masterKey = config.masterKey;
    const normalizedEndpoint = config.endpoint.startsWith("http")
      ? config.endpoint
      : `https://${config.endpoint}`;
    this.client = new S3Client({
      region: config.region,
      endpoint: normalizedEndpoint,
      forcePathStyle: false,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async putEncrypted(
    storageKey: string,
    plaintext: Buffer,
    contentType: string
  ): Promise<StoredObjectResult> {
    const plaintextSha256 = sha256Hex(plaintext);
    const { ciphertext, ivHex, tagHex } = encryptBuffer(
      plaintext,
      this.masterKey
    );

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        Body: ciphertext,
        ContentType: "application/octet-stream",
        ACL: "private",
        Metadata: {
          "original-content-type": contentType,
          "plaintext-sha256": plaintextSha256,
        },
      })
    );

    return {
      driver: "vultr",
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
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
      })
    );
    if (!response.Body) {
      throw new Error(`Vultr Object Storage object not found: ${storageKey}`);
    }
    const bytes = await response.Body.transformToByteArray();
    return decryptBuffer(Buffer.from(bytes), ivHex, tagHex, this.masterKey);
  }

  async deleteObject(storageKey: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
      })
    );
  }
}
