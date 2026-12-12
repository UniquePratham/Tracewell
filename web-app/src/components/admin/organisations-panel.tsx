"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useEffect, useState } from "react";
import {
  Button,
  INPUT_CLASS,
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/primitives";

interface OrgItem {
  id: string;
  code: string;
  name: string;
  orgType: string;
  isActive: boolean;
  isAuthorised: boolean;
  dids: Array<{ did: string; roleLabel: string; isSandboxSimulated: boolean }>;
  _count: { users: number; custodySamples: number };
}

export function OrganisationsPanel() {
  const [orgs, setOrgs] = useState<OrgItem[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [orgType, setOrgType] = useState("LABORATORY");
  const [isAuthorised, setIsAuthorised] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  async function loadOrgs() {
    const res = await fetch("/api/organisations");
    if (res.ok) setOrgs((await res.json()).organisations ?? []);
  }

  useEffect(() => {
    void loadOrgs();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/organisations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, name, orgType, isActive: true, isAuthorised }),
    });
    const d = await res.json();
    setMsg(res.ok ? `Saved organisation ${d.organisation.code}` : friendlyError(res.status, d.error, "Failed"));
    await loadOrgs();
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 [&>*]:min-w-0">
        <Panel className="lg:col-span-4">
          <PanelHeader title="Create or update organisation" />
          <form onSubmit={handleSave} className="space-y-3 p-4 text-xs">
            {msg && (
              <div
                role="status"
                style={{
                  backgroundColor: "var(--tone-info-bg)",
                  borderColor: "var(--tone-info-border)",
                  color: "var(--tone-info-fg)",
                }}
                className="border-2 p-2"
              >
                {msg}
              </div>
            )}
            <div>
              <label htmlFor="org-code" className="mb-1 block font-medium text-[var(--color-ink-2)]">
                Organisation code
              </label>
              <input
                id="org-code"
                type="text"
                required
                placeholder="Code (e.g. LAB-C)"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="org-name" className="mb-1 block font-medium text-[var(--color-ink-2)]">
                Organisation name
              </label>
              <input
                id="org-name"
                type="text"
                required
                placeholder="Organisation Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="org-type" className="mb-1 block font-medium text-[var(--color-ink-2)]">
                Organisation type
              </label>
              <select
                id="org-type"
                value={orgType}
                onChange={(e) => setOrgType(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="HOSPITAL">HOSPITAL</option>
                <option value="COLLECTION">COLLECTION</option>
                <option value="TRANSPORT">TRANSPORT</option>
                <option value="LABORATORY">LABORATORY</option>
                <option value="TESTING">TESTING</option>
                <option value="VERIFIER">VERIFIER</option>
              </select>
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isAuthorised}
                onChange={(e) => setIsAuthorised(e.target.checked)}
              />
              Authorised for sample custody transfers
            </label>
            <Button type="submit">Save organisation</Button>
          </form>
        </Panel>

        <Panel className="lg:col-span-8">
          <PanelHeader title={`Organisations (${orgs.length})`} />
          <div className="divide-y divide-[var(--color-rule)]">
            {orgs.map((o) => (
              <div key={o.id} className="space-y-1 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-[var(--color-ink)]">
                    <span>{o.code}</span> — {o.name}
                  </div>
                  <div className="flex gap-1.5">
                    <StatusBadge label={o.orgType} tone="info" mono />
                    <StatusBadge
                      label={o.isAuthorised ? "AUTHORISED" : "UNAUTHORISED"}
                      tone={o.isAuthorised ? "success" : "danger"}
                      mono
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 text-[11px] text-[var(--color-muted)]">
                  <span>Users: {o._count.users}</span>
                  <span>Active samples: {o._count.custodySamples}</span>
                  <span className="truncate">
                    DID: {o.dids[0]?.did ?? "Not provisioned"}{" "}
                    {o.dids[0]?.isSandboxSimulated ? "(Sandbox Team Account DID)" : ""}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}
