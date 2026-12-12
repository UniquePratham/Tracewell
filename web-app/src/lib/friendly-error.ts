/**
 * Turns an API failure into a plain sentence that says what happened and what
 * to do next. The server's own error responses stay as they are; this only
 * changes what the interface shows. Messages from the Error Prevention Engine
 * (which already explain what went wrong and how to resolve it) pass through.
 */

type Rule = [RegExp, string];

// Known server messages that read like developer text.
const KNOWN: Rule[] = [
  [/\?ref=|code query parameter required/i, "Paste the QR token from the label (it starts with twq_), or scan the label."],
  [/^Sample or proof reference not found|^Sample QR not found|^Transfer QR not found/i, "We couldn't find a sample for that code. Check it was copied in full, or scan the label again."],
  [/^Sample not found|^Parent sample not found/i, "We couldn't find that sample. It may have been removed, or the code may be mistyped."],
  [/^Authentication required|Invalid or expired capability token/i, "Your session has ended. Sign in again to continue."],
  [/^Invalid email or password/i, "That email and password don't match an account. Check them and try again."],
  [/^User account is inactive|Organisation is inactive/i, "This account is switched off. Ask your organisation's admin to reactivate it."],
  [/^Forbidden: role .* lacks permission/i, "Your role can't do this. Ask someone with the right role, or an admin, to do it."],
  [/^Forbidden/i, "Your organisation doesn't have access to this record. Ask the organisation that holds it to share it."],
  [/^Idempotency key reused/i, "This was already submitted with different details. Refresh the page and try again."],
  [/^Invalid JSON request body|^Invalid .* payload|^Invalid upload metadata|^Invalid multipart/i, "Some fields are missing or not in the right format. Check the form and try again."],
  [/^Uploaded file cannot be empty|^Missing required file field/i, "Choose a file to upload first."],
  [/exceeds maximum upload size|larger than 10 ?MB|larger than 10 ?MiB/i, "That file is larger than 10 MB. Upload a smaller image or PDF."],
  [/^EVIDENCE_HASH_MISMATCH/i, "This file's fingerprint doesn't match the one recorded, so it may have been changed. Upload the original file."],
  [/^Failed to retrieve or decrypt evidence/i, "We couldn't open this evidence file right now. Try again in a minute."],
  [/^Credential has not been issued to Sethu yet/i, "This credential hasn't been issued on Sethu yet. Issue it first, then try again."],
  [/does not have an active Sethu DID yet/i, "The collecting organisation isn't set up on Sethu yet. An admin can set it up from the Credentials page."],
  [/requires organiser approval/i, "This needs approval from the Sethu organisers before credentials can be issued. Try again once it's approved."],
];

const BY_STATUS: Record<number, string> = {
  400: "Something in the request wasn't right. Check the details and try again.",
  401: "Your session has ended. Sign in again to continue.",
  403: "You don't have permission to do this. Ask an admin if you think you should.",
  404: "We couldn't find what you were looking for. Check the code or link and try again.",
  409: "This clashes with the record's current state. Refresh the page to see the latest, then try again.",
  413: "That file is too large. Upload a file under 10 MB.",
  422: "Some details couldn't be accepted. Check the highlighted fields and try again.",
  429: "Too many attempts in a short time. Wait a moment, then try again.",
};

const SERVER = "Something went wrong on our side. Your data is safe; try again in a minute.";
export const NETWORK_ERROR = "We couldn't reach TraceWell. Check your internet connection and try again.";

function looksTechnical(msg: string): boolean {
  return (
    /[<>{}[\]?=_]{1}|\b(payload|query|parameter|JSON|HTTP|undefined|null|stack|Prisma|TypeError|ECONN|fetch)\b/i.test(msg) ||
    /^[A-Z0-9_]+$/.test(msg)
  );
}

/** Plain-language message for a failed response. `fallback` is used when nothing better fits. */
export function friendlyError(status: number | undefined, serverMessage?: unknown, fallback?: string): string {
  const raw = typeof serverMessage === "string" ? serverMessage.trim() : "";
  if (status === undefined || status === 0) return NETWORK_ERROR;
  for (const [re, text] of KNOWN) if (re.test(raw)) return text;
  if (status >= 500) return SERVER;
  // Rule engine and other well-formed sentences pass through unchanged.
  if (raw && !looksTechnical(raw) && raw.length < 300) return raw;
  return BY_STATUS[status] ?? fallback ?? "That didn't work. Try again, and if it keeps happening, contact your admin.";
}

/** For thrown errors (network failures, aborted requests). */
export function friendlyThrown(e: unknown): string {
  if (e instanceof Error && e.name === "AbortError") return "The request was cancelled.";
  if (e instanceof TypeError) return NETWORK_ERROR;
  if (e instanceof Error && e.message && !looksTechnical(e.message)) return e.message;
  return NETWORK_ERROR;
}
