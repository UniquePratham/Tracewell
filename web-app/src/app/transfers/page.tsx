"use client";

import React from "react";
import { History, PackageCheck, Send } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { TabbedWorkspace } from "@/components/tabbed-workspace";
import { ReceiveHandoverPanel } from "@/components/transfers/receive-handover-panel";
import { SendTransferPanel } from "@/components/transfers/send-transfer-panel";
import { HistoryPanel } from "@/components/transfers/history-panel";

const TABS = [
  { id: "send", label: "Send", icon: Send, permissions: ["transfer:initiate" as const], render: () => <SendTransferPanel /> },
  { id: "receive", label: "Waiting for you", icon: PackageCheck, permissions: ["transfer:receive" as const, "transfer:pickup" as const], render: () => <ReceiveHandoverPanel /> },
  { id: "history", label: "History", icon: History, permissions: ["sample:read" as const], render: () => <HistoryPanel /> },
];

export default function TransfersPage() {
  return (
    <AppShell
      title="Custody transfers"
      subtitle="Two-party handover: custody moves only after the receiver scans and acknowledges"
    >
      <TabbedWorkspace tabs={TABS} label="Transfer workspace" idBase="transfers" />
    </AppShell>
  );
}
