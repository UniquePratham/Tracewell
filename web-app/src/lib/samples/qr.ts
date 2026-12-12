import QRCode from "qrcode";
import { getServerEnv } from "@/lib/env";

export async function generateQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: "M",
  });
}

export function buildSampleQrPayload(qrToken: string): string {
  const baseUrl = getServerEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  return `${baseUrl}/verify?token=${encodeURIComponent(qrToken)}`;
}

export function buildTransferQrPayload(transferQrToken: string): string {
  return `TRACEWELL:TRF:${transferQrToken}`;
}

export function extractOpaqueTokenFromScan(rawScan: string): {
  kind: "SAMPLE" | "TRANSFER" | "UNKNOWN";
  token: string;
} {
  const trimmed = rawScan.trim();
  if (trimmed.startsWith("TRACEWELL:TRF:")) {
    return {
      kind: "TRANSFER",
      token: trimmed.slice("TRACEWELL:TRF:".length).trim(),
    };
  }
  if (trimmed.startsWith("twt_")) {
    return { kind: "TRANSFER", token: trimmed };
  }
  if (trimmed.startsWith("twq_")) {
    return { kind: "SAMPLE", token: trimmed };
  }
  try {
    const url = new URL(trimmed);
    const token = url.searchParams.get("token");
    if (token) {
      return {
        kind: token.startsWith("twt_") ? "TRANSFER" : "SAMPLE",
        token,
      };
    }
  } catch {
    // raw text sample code or unknown token
  }
  return { kind: "UNKNOWN", token: trimmed };
}
