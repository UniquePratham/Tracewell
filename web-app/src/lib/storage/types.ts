export interface StoredObjectResult {
  driver: "vultr" | "local";
  storageKey: string;
  ivHex: string;
  tagHex: string;
  plaintextSha256: string;
  sethuMediaHash: string;
  byteSize: number;
}

export interface StorageProvider {
  readonly driver: "vultr" | "local";
  putEncrypted(
    storageKey: string,
    plaintext: Buffer,
    contentType: string
  ): Promise<StoredObjectResult>;
  getDecrypted(
    storageKey: string,
    ivHex: string,
    tagHex: string
  ): Promise<Buffer>;
  deleteObject(storageKey: string): Promise<void>;
}
