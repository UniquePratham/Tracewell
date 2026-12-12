import { redirect } from "next/navigation";

// Merged into /transfers (Send tab). Kept so old links and bookmarks still work.
export default async function InitiateTransferRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const sampleId = typeof sp.sampleId === "string" ? sp.sampleId : null;
  redirect(`/transfers?tab=send${sampleId ? `&sampleId=${encodeURIComponent(sampleId)}` : ""}`);
}
