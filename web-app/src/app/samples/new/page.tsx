import { redirect } from "next/navigation";

/**
 * Registration now happens in a dialog on the sample registry. This route is
 * kept so bookmarks, the sidebar entry and the command palette still work:
 * it opens the registry with the dialog already open.
 */
export default function RegisterSamplePage() {
  redirect("/samples?new=1");
}
