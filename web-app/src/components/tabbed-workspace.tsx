"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import type { UserRole } from "@prisma/client";
import { loadSession } from "@/components/app-shell";
import { Tabs, TabPanel, useTabParam, type TabItem } from "@/components/ui/tabs";
import { hasPermission, type Permission } from "@/lib/rbac";

export interface WorkspaceTab extends TabItem {
  /** Shown only when the signed-in role holds at least one of these. */
  permissions: Permission[];
  render: () => React.ReactNode;
}

/**
 * A page made of permission-filtered tabs. A tab the role may not use is not
 * rendered at all, matching the API's refusal; if no tab is allowed the page
 * says so instead of showing an empty shell.
 */
export function TabbedWorkspace(props: { tabs: WorkspaceTab[]; label: string; idBase: string }) {
  return (
    <Suspense fallback={<div className="h-10" aria-hidden="true" />}>
      <TabbedWorkspaceInner {...props} />
    </Suspense>
  );
}

function TabbedWorkspaceInner({
  tabs,
  label,
  idBase,
}: {
  tabs: WorkspaceTab[];
  label: string;
  idBase: string;
}) {
  const [role, setRole] = useState<UserRole | null>(null);
  const [resolved, setResolved] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void loadSession().then((s) => {
      if (cancelled) return;
      setRole((s?.role as UserRole) ?? null);
      setResolved(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const allowed = useMemo(
    () => (role ? tabs.filter((t) => t.permissions.some((p) => hasPermission(role, p))) : []),
    [role, tabs]
  );
  const ids = allowed.map((t) => t.id);
  const [value, setValue] = useTabParam(ids, ids[0] ?? "");
  const current = ids.includes(value) ? value : ids[0];

  if (!resolved) return <div className="h-10" aria-hidden="true" />;
  if (allowed.length === 0) {
    return (
      <p className="border-2 border-[var(--color-rule)] bg-[var(--color-paper-3)] p-4 text-xs text-[var(--color-ink-2)]">
        Your role does not have access to this area.
      </p>
    );
  }

  const active = allowed.find((t) => t.id === current)!;
  return (
    <div className="space-y-4">
      {allowed.length > 1 && (
        <Tabs tabs={allowed} value={current} onChange={setValue} label={label} idBase={idBase} />
      )}
      <TabPanel idBase={idBase} id={active.id} key={active.id}>
        {active.render()}
      </TabPanel>
    </div>
  );
}
