import { redirect } from "next/navigation";

// Merged into /transfers (Receive tab). Kept so old links and bookmarks still work.
export default function ReceiveTransferRedirect() {
  redirect("/transfers?tab=receive");
}
