"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { m, useReducedMotion } from "motion/react";
import { BadgeCheck, Camera, Clock3, IdCard, KeyRound, ShieldAlert, Trash2, UserRound, Users } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button, INPUT_CLASS, Panel, PanelHeader, SkeletonRows } from "@/components/ui/primitives";
import { friendlyError } from "@/lib/friendly-error";

type Profile = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  organisation: { name: string; code: string; orgType: string };
  createdAt: string;
  avatar: string | null;
  canApprove: boolean;
};
type Identity = {
  status: "PENDING" | "VERIFIED" | "REJECTED" | "LEGACY";
  serviceIdMasked: string | null;
  verifiedAt: string | null;
  verifiedByName: string | null;
  verifiedOrgName: string | null;
  note: string | null;
};
type Msg = { tone: "ok" | "err"; text: string } | null;

const ROLE_LABEL: Record<string, string> = {
  PLATFORM_ADMIN: "Platform administrator",
  COLLECTION_OFFICER: "Collection officer",
  TRANSPORT_PERSONNEL: "Transport personnel",
  LAB_RECEPTION_OFFICER: "Lab reception officer",
  LAB_TECHNICIAN: "Lab technician",
  INDEPENDENT_VERIFIER: "Independent verifier",
};

/** Resize a photo in the browser to a 256 px square JPEG, so only a small image is sent. */
async function toAvatar(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Use a PNG, JPG or WebP image.");
  if (file.size > 8 * 1024 * 1024) throw new Error("That photo is larger than 8 MB. Choose a smaller one.");
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't process images.");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
  return canvas.toDataURL("image/jpeg", 0.85);
}

function Note({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p
      role={msg.tone === "err" ? "alert" : "status"}
      className={`text-[11px] font-bold ${msg.tone === "err" ? "text-[var(--tone-danger-fg)]" : "text-[var(--color-accent)]"}`}
    >
      {msg.text}
    </p>
  );
}

function IdentityCard({ identity, org }: { identity: Identity; org: string }) {
  const reduce = useReducedMotion();
  const when = identity.verifiedAt ? new Date(identity.verifiedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null;
  const tone =
    identity.status === "VERIFIED"
      ? { border: "var(--color-accent)", label: "Verified", Icon: BadgeCheck }
      : identity.status === "PENDING"
        ? { border: "var(--tone-warning-border)", label: "Waiting for verification", Icon: Clock3 }
        : identity.status === "REJECTED"
          ? { border: "var(--tone-danger-border)", label: "Not verified", Icon: ShieldAlert }
          : { border: "var(--color-rule)", label: "Seeded demo account, service ID not verified", Icon: IdCard };
  const Icon = tone.Icon;
  return (
    <div className="tw-id-card relative overflow-hidden border-2 bg-[var(--color-paper-3)] p-4" style={{ borderColor: tone.border }}>
      <div className="flex items-start gap-3">
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center border-2" style={{ borderColor: tone.border }}>
          {identity.status === "VERIFIED" ? (
            <svg viewBox="0 0 24 24" className="h-6 w-6 text-[var(--color-accent)]" aria-hidden="true">
              <m.path
                d="M5 12.5l4.5 4.5L19 7.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="square"
                initial={reduce ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.45, delay: 0.2, ease: "easeOut" }}
              />
            </svg>
          ) : (
            <Icon className="h-5 w-5 text-[var(--color-ink-2)]" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted)]">Service ID</div>
          <div className="font-mono text-lg font-extrabold tracking-wider text-[var(--color-ink)]">
            {identity.serviceIdMasked ?? "Not recorded"}
          </div>
          <div className="mt-1 text-xs font-bold" style={{ color: identity.status === "VERIFIED" ? "var(--color-accent)" : "var(--color-ink-2)" }}>
            {tone.label}
          </div>
          <p className="mt-1 text-[11px] leading-4 text-[var(--color-muted)]">
            {identity.status === "VERIFIED" &&
              `Verified by ${identity.verifiedByName ?? "an approver"} at ${identity.verifiedOrgName ?? org}${when ? ` on ${when}` : ""}.`}
            {identity.status === "PENDING" && `${org} has not checked your service ID yet.`}
            {identity.status === "REJECTED" &&
              `${identity.verifiedOrgName ?? org} could not verify it${identity.note ? `: ${identity.note}` : "."}`}
            {identity.status === "LEGACY" &&
              "This account was created by the demo seed before service IDs existed, so no organisation has verified it."}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [detailsMsg, setDetailsMsg] = useState<Msg>(null);
  const [avatarMsg, setAvatarMsg] = useState<Msg>(null);
  const [pwMsg, setPwMsg] = useState<Msg>(null);
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/profile", { cache: "no-store" });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLoadError(friendlyError(res.status, d.error, "We couldn't load your profile."));
      return;
    }
    setProfile(d.profile);
    setIdentity(d.identity);
    setName(d.profile.name);
    setPhone(d.profile.phone ?? "");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function saveDetails(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setDetailsMsg({ tone: "err", text: "Enter your full name (at least 2 characters)." });
      document.getElementById("pf-name")?.focus();
      return;
    }
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), phone: phone.trim() }),
    });
    const d = await res.json().catch(() => ({}));
    setDetailsMsg(res.ok ? { tone: "ok", text: "Details saved." } : { tone: "err", text: friendlyError(res.status, d.error) });
    if (res.ok) void load();
  }

  async function sendAvatar(image: string | null) {
    const res = await fetch("/api/profile/avatar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image }),
    });
    const d = await res.json().catch(() => ({}));
    setAvatarMsg(res.ok ? { tone: "ok", text: image ? "Photo updated." : "Photo removed." } : { tone: "err", text: friendlyError(res.status, d.error) });
    if (res.ok) void load();
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    try {
      await sendAvatar(await toAvatar(file));
    } catch (err) {
      setAvatarMsg({ tone: "err", text: err instanceof Error ? err.message : "That photo could not be read." });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw.next.length < 8) {
      setPwMsg({ tone: "err", text: "The new password must be at least 8 characters." });
      document.getElementById("pf-pw-new")?.focus();
      return;
    }
    if (pw.next !== pw.again) {
      setPwMsg({ tone: "err", text: "The two new passwords don't match." });
      document.getElementById("pf-pw-again")?.focus();
      return;
    }
    const res = await fetch("/api/profile/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: pw.current, newPassword: pw.next }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setPw({ current: "", next: "", again: "" });
      setPwMsg({ tone: "ok", text: "Password changed. Use it next time you sign in." });
    } else {
      setPwMsg({ tone: "err", text: friendlyError(res.status, d.error) });
      if (res.status === 403) document.getElementById("pf-pw-current")?.focus();
    }
  }

  return (
    <AppShell title="Your profile" subtitle="Personal details, photo and verified service ID">
      {loadError && (
        <Panel>
          <p role="alert" className="p-4 text-xs font-bold text-[var(--tone-danger-fg)]">{loadError}</p>
        </Panel>
      )}
      {!profile || !identity ? (
        !loadError && <Panel><SkeletonRows rows={4} /></Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <Panel>
              <div className="flex items-center gap-4 p-4">
                <div className="group relative h-24 w-24 shrink-0">
                  {profile.avatar ? (
                    <img src={profile.avatar} alt={`${profile.name}'s profile photo`} className="h-24 w-24 border-2 border-[var(--color-ink-rule)] object-cover" />
                  ) : (
                    <span className="flex h-24 w-24 items-center justify-center border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] text-2xl font-extrabold text-[var(--color-accent)]" aria-hidden="true">
                      {profile.name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join("") || <UserRound className="h-8 w-8" />}
                    </span>
                  )}
                  <input ref={fileRef} id="pf-photo" type="file" accept="image/png,image/jpeg,image/webp" className="peer sr-only" onChange={(e) => void onPhoto(e.target.files?.[0])} />
                  <label
                    htmlFor="pf-photo"
                    className="absolute -bottom-2 -right-2 flex h-9 w-9 cursor-pointer items-center justify-center border-2 border-[var(--color-ink-rule)] bg-[var(--color-accent)] text-[var(--color-accent-ink)] transition-transform hover:scale-110 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--color-accent)]"
                    title="Upload a profile photo"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only">Upload a profile photo</span>
                  </label>
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-extrabold text-[var(--color-ink)]">{profile.name}</h2>
                  <div className="text-xs font-bold text-[var(--color-accent)]">{ROLE_LABEL[profile.role] ?? profile.role}</div>
                  <div className="mt-0.5 truncate text-xs text-[var(--color-muted)]">
                    {profile.organisation.name} ({profile.organisation.code})
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-[var(--color-muted)]">{profile.email}</div>
                  {profile.avatar && (
                    <button type="button" onClick={() => void sendAvatar(null)} className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--color-ink-2)] hover:text-[var(--tone-danger-fg)]">
                      <Trash2 className="h-3 w-3" aria-hidden="true" /> Remove photo
                    </button>
                  )}
                </div>
              </div>
              <div className="px-4 pb-3"><Note msg={avatarMsg} /></div>
            </Panel>

            <IdentityCard identity={identity} org={profile.organisation.name} />

            {profile.canApprove && (
              <Link
                href="/approvals"
                className="tw-trust-card flex items-center gap-3 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] p-4"
              >
                <span className="tw-seal relative flex h-6 w-6 items-center justify-center">
                  <Users className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-[var(--color-ink)]">Member approvals</span>
                  <span className="block text-[11px] text-[var(--color-muted)]">
                    {profile.role === "PLATFORM_ADMIN"
                      ? "Verify service IDs for any organisation"
                      : `Verify service IDs of people joining ${profile.organisation.name}`}
                  </span>
                </span>
              </Link>
            )}
          </div>

          <div className="space-y-4 lg:col-span-7">
            <Panel>
              <PanelHeader title="Personal details" subtitle="Your email, role and organisation are managed by your organisation" />
              <form onSubmit={saveDetails} className="grid gap-3 p-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="pf-name" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">Full name</label>
                  <input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} className={INPUT_CLASS} maxLength={120} />
                </div>
                <div>
                  <label htmlFor="pf-phone" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">Work phone (optional)</label>
                  <input id="pf-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className={INPUT_CLASS} inputMode="tel" maxLength={24} placeholder="+91 …" />
                </div>
                <div>
                  <label htmlFor="pf-email" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">Email</label>
                  <input id="pf-email" value={profile.email} readOnly className={`${INPUT_CLASS} opacity-70`} />
                </div>
                <div className="flex items-center gap-3 sm:col-span-2">
                  <Button type="submit">Save details</Button>
                  <Note msg={detailsMsg} />
                </div>
              </form>
            </Panel>

            <Panel>
              <PanelHeader title="Password" subtitle="Enter your current password to set a new one" />
              {profile.email.endsWith(".demo") ? (
                <p className="p-4 text-xs leading-5 text-[var(--color-muted)]">
                  This is a shared demo account, so its password stays as published for everyone trying TraceWell.
                  Request your own account on the sign-up page to set a private password.
                </p>
              ) : (
              <form onSubmit={changePassword} className="grid gap-3 p-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="pf-pw-current" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">Current password</label>
                  <input id="pf-pw-current" type="password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} className={INPUT_CLASS} />
                </div>
                <div>
                  <label htmlFor="pf-pw-new" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">New password</label>
                  <input id="pf-pw-new" type="password" autoComplete="new-password" required value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className={INPUT_CLASS} />
                </div>
                <div>
                  <label htmlFor="pf-pw-again" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">Repeat new password</label>
                  <input id="pf-pw-again" type="password" autoComplete="new-password" required value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} className={INPUT_CLASS} />
                </div>
                <div className="flex items-center gap-3 sm:col-span-3">
                  <Button type="submit" variant="secondary">
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> Change password
                  </Button>
                  <Note msg={pwMsg} />
                </div>
              </form>
              )}
            </Panel>
          </div>
        </div>
      )}
    </AppShell>
  );
}
