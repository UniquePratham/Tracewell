import type { Prisma } from "@prisma/client";

/**
 * Sample codes may contain spaces ("WBS 102"). In a URL that becomes
 * "WBS%20102", and a route param can reach us still encoded. These helpers
 * turn whatever arrived (raw, encoded once, typed with odd spacing or case)
 * into one lookup, without ever throwing on a malformed "%" sequence.
 */

/** Decode a route param once; malformed input (e.g. "%E0%A4%A") is kept as is. */
export function decodeSampleParam(raw: string): string {
  if (!raw.includes("%")) return raw;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Canonical form of a sample code: trimmed, single spaces, upper case. */
export function normaliseSampleCode(code: string): string {
  return code.trim().replace(/\s+/g, " ").toUpperCase();
}

/**
 * Prisma filter matching a sample by its id or by its code. The code match is
 * case insensitive and tolerant of encoding and extra spaces, so "wbs 102",
 * "WBS  102" and "WBS%20102" all find the sample stored as "WBS 102".
 */
export function sampleRefWhere(ref: string): { OR: Prisma.SampleWhereInput[] } {
  const raw = ref.trim();
  const code = normaliseSampleCode(decodeSampleParam(raw));
  return {
    OR: [
      { id: raw },
      { sampleCode: { equals: code, mode: "insensitive" } },
    ],
  };
}

/** URL path to a sample's page, encoded exactly once. */
export function samplePath(code: string, suffix = ""): string {
  return `/samples/${encodeURIComponent(code)}${suffix}`;
}
