import { redirect } from "next/navigation";

// Merged into /admin (Audit logs tab).
export default function AuditLogsRedirect() {
  redirect("/admin?tab=audit-logs");
}
