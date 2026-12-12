"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useState } from "react";
import Link from "next/link";
import { BadgeCheck, Clock3, IdCard } from "lucide-react";
import { Button, INPUT_CLASS, Panel, PanelHeader } from "@/components/ui/primitives";
import { ThemeToggle } from "@/components/theme-toggle";

const SERVICE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9\-_/.]{2,39}$/;

const ROLES = [
  "COLLECTION_OFFICER",
  "TRANSPORT_PERSONNEL",
  "LAB_RECEPTION_OFFICER",
  "LAB_TECHNICIAN",
  "INDEPENDENT_VERIFIER",
];

const ORGS = [
  { code: "HOSP-A", name: "Hospital A" },
  { code: "COLL-DEPT", name: "Collection Department (Hospital A)" },
  { code: "TRANS-ORG", name: "ColdChain Transport Organisation" },
  { code: "LAB-B", name: "Diagnostic Laboratory B" },
  { code: "TEST-DEPT", name: "Testing Department (Laboratory B)" },
  { code: "AUDIT-VERIFIER", name: "Independent Verification Authority" },
];

export default function RegisterPage() {
    const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("COLLECTION_OFFICER");
  const [organisationCode, setOrganisationCode] = useState("HOSP-A");
  const [serviceId, setServiceId] = useState("");
  const [serviceIdError, setServiceIdError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ organisationName: string; email: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!SERVICE_ID_PATTERN.test(serviceId.trim())) {
      setServiceIdError("Enter the service ID your organisation gave you: 3 to 40 letters or digits (dashes allowed).");
      document.getElementById("reg-service-id")?.focus();
      return;
    }
    setServiceIdError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, role, organisationCode, serviceId: serviceId.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(friendlyError(res.status, data.error, "Registration failed"));
        return;
      }
      setPending({ organisationName: data.organisationName ?? organisationCode, email: data.email ?? email });
    } catch {
      setError("Network error during registration");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-paper)] px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-sm font-extrabold text-[var(--color-accent)]">
            TRACEWELL
          </Link>
          <ThemeToggle />
        </div>

        <Panel>
          <PanelHeader
            title="Request an operator account"
            subtitle="Your organisation verifies your service ID before you can sign in"
          />
          {pending ? (
            <div className="space-y-3 p-5 text-center" role="status">
              <span className="tw-pending-mark mx-auto flex h-14 w-14 items-center justify-center border-2 border-[var(--color-accent)] text-[var(--color-accent)]">
                <Clock3 className="h-7 w-7" aria-hidden="true" />
              </span>
              <h2 className="text-base font-extrabold text-[var(--color-ink)]">Request sent to {pending.organisationName}</h2>
              <p className="text-xs leading-5 text-[var(--color-muted)]">
                An approver at {pending.organisationName} will check your service ID. Once it is verified you can sign in
                as <span className="font-bold text-[var(--color-ink-2)]">{pending.email}</span>.
              </p>
              <ol className="mx-auto max-w-xs space-y-1.5 text-left text-[11px] text-[var(--color-ink-2)]">
                <li className="flex items-center gap-2"><BadgeCheck className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" /> Request recorded in the audit log</li>
                <li className="flex items-center gap-2"><Clock3 className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" /> Waiting for your organisation to verify</li>
                <li className="flex items-center gap-2 text-[var(--color-muted)]"><BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> Then sign in with your email and password</li>
              </ol>
              <Link href="/login" className="wayfind-btn inline-flex border-2 border-[var(--color-ink-rule)] px-3 py-1.5 text-xs font-bold text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]">
                Go to sign in
              </Link>
            </div>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-3 p-4">
            {error && (
              <div
                role="alert"
                style={{
                  backgroundColor: "var(--tone-danger-bg)",
                  borderColor: "var(--tone-danger-border)",
                  color: "var(--tone-danger-fg)",
                }}
                className="border-2 px-3 py-2 text-xs"
              >
                {error}
              </div>
            )}
            <div>
              <label htmlFor="reg-name" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                Full name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="reg-email" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="reg-password" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                Password (min 8 characters)
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="reg-role" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                Role
              </label>
              <select
                id="reg-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className={INPUT_CLASS}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="reg-org" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                Organisation
              </label>
              <select
                id="reg-org"
                value={organisationCode}
                onChange={(e) => setOrganisationCode(e.target.value)}
                className={INPUT_CLASS}
              >
                {ORGS.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.code} — {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="reg-service-id" className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-2)]">
                <IdCard className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                Service ID
              </label>
              <input
                id="reg-service-id"
                value={serviceId}
                onChange={(e) => {
                  setServiceId(e.target.value);
                  if (serviceIdError) setServiceIdError(null);
                }}
                placeholder="e.g. HA-EMP-20417"
                autoComplete="off"
                aria-invalid={serviceIdError ? true : undefined}
                aria-describedby="reg-service-id-help"
                className={`${INPUT_CLASS} font-mono uppercase`}
              />
              <p id="reg-service-id-help" className={`mt-1 text-[11px] ${serviceIdError ? "font-bold text-[var(--tone-danger-fg)]" : "text-[var(--color-muted)]"}`}>
                {serviceIdError ??
                  "Your staff or employee number from this organisation. An approver there checks it before you can sign in."}
              </p>
            </div>
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? "Sending request..." : "Request access"}
            </Button>
          </form>
          )}
        </Panel>

        <div className="text-center text-xs text-[var(--color-muted)]">
          Already registered?{" "}
          <Link href="/login" className="font-bold text-[var(--color-accent)] hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
