"use client";

import React from "react";
import { Building2, ScrollText } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { TabbedWorkspace } from "@/components/tabbed-workspace";
import { AuditLogsPanel } from "@/components/admin/audit-logs-panel";
import { OrganisationsPanel } from "@/components/admin/organisations-panel";

const TABS = [
  { id: "organisations", label: "Organisations", icon: Building2, permissions: ["admin:organisations" as const], render: () => <OrganisationsPanel /> },
  { id: "audit-logs", label: "Audit logs", icon: ScrollText, permissions: ["admin:audit_logs" as const], render: () => <AuditLogsPanel /> },
];

export default function AdministrationPage() {
  return (
    <AppShell
      title="Administration"
      subtitle="Authorised organisations, Sethu DID mappings, and the security audit trail"
    >
      <TabbedWorkspace tabs={TABS} label="Administration" idBase="admin" />
    </AppShell>
  );
}
