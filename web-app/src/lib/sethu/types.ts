export type DidSubjectType = "Human" | "Organization" | "NonHuman";
export type DidRole = "issuer" | "holder" | "verifier";

export interface SethuDidRecord {
  did: string;
  subject_type: DidSubjectType;
  label?: string | null;
  role?: DidRole | null;
  status?: string;
  created_at?: string;
}

export interface SethuSchemaRecord {
  schema_id: string;
  name: string;
  version: string;
  credential_type: string;
  author_did?: string;
  json_schema?: Record<string, unknown>;
  disclosable?: string[];
  status: "pending" | "active" | "rejected" | "revoked" | string;
}

export interface SethuIssuerStatus {
  issuer_did: string;
  schema_id: string;
  status: "Requested" | "Approved" | "Revoked" | string;
}

export interface SethuAssetCreateInput {
  asset_id: string;
  creator_did: string;
  owner_did?: string;
  metadata_hash: string;
  media_hash: string;
  metadata_uri?: string;
  media_uri?: string;
}

export interface SethuAssetRecord {
  asset_id: string;
  creator_did: string;
  owner_did: string;
  /** The live Sethu API names the holder current_owner_id (and creator_id). */
  current_owner_id?: string;
  creator_id?: string;
  metadata_hash: string;
  media_hash: string;
  metadata_uri?: string | null;
  media_uri?: string | null;
  created_at?: string;
  tx_hash?: string;
}

export interface SethuAssetHistoryResponse {
  asset_id: string;
  events: Array<{
    event_type?: string;
    from_did?: string | null;
    to_did?: string | null;
    timestamp?: string;
    tx_hash?: string;
    [key: string]: unknown;
  }>;
}

export interface SethuProofBundleResponse {
  asset_id: string;
  [key: string]: unknown;
}

export interface SethuCredentialIssueInput {
  issuer_did: string;
  schema_id: string;
  holder_did: string;
  claims: Record<string, unknown>;
  valid_until?: string;
}

export interface SethuCredentialRecord {
  credential_id: string;
  format?: string;
  credential?: string;
  issuer_did?: string;
  holder_did?: string;
  schema_id?: string;
  status?: string;
}

export interface SethuPresentationInput {
  credential_id: string;
  holder_did: string;
  disclose: string[];
  nonce: string;
  audience: string;
}

export interface SethuPresentationResponse {
  format: string;
  presentation: string;
}

export interface SethuVerifyInput {
  credential: string;
  nonce?: string;
  audience?: string;
}

export interface SethuVerifyResponse {
  valid: boolean;
  revealed_claims?: Record<string, unknown>;
  checks?: Record<string, unknown> | Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface SethuApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    detail?: unknown;
  };
}

export type SethuHealthStatus =
  | "NOT_CHECKED"
  | "OK"
  | "DEGRADED"
  | "RATE_LIMITED"
  | "KEY_PAUSED"
  | "UNREACHABLE";
