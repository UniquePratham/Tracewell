import { redirect } from "next/navigation";

// Merged into /admin (Organisations tab).
export default function OrganisationsRedirect() {
  redirect("/admin?tab=organisations");
}
