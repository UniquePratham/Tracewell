import React from "react";
import { iconForStatus } from "./icons";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function Panel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] text-[var(--color-ink)]",
        className
      )}
    >
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] px-4 py-3">
      <div className="min-w-0">
        <h2 className="text-sm font-bold tracking-tight text-[var(--color-ink)]">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">{subtitle}</p>
        )}
      </div>
      {action}
    </div>
  );
}

export function PlateStat({
  label,
  value,
  hint,
}: {
  label: string;
  value: number | string;
  hint?: string;
}) {
  return (
    <div className="wayfind-plate flex flex-col justify-between p-4">
      <div className="text-xs font-medium opacity-85">{label}</div>
      <div className="wayfind-plate-figure mt-2 text-3xl leading-none tabular-nums">
        {value}
      </div>
      {hint && <div className="mt-2 text-[11px] opacity-70">{hint}</div>}
    </div>
  );
}

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

const TONE_STYLE_MAP: Record<Tone, React.CSSProperties> = {
  neutral: {
    backgroundColor: "var(--tone-neutral-bg)",
    borderColor: "var(--tone-neutral-border)",
    color: "var(--tone-neutral-fg)",
  },
  info: {
    backgroundColor: "var(--tone-info-bg)",
    borderColor: "var(--tone-info-border)",
    color: "var(--tone-info-fg)",
  },
  success: {
    backgroundColor: "var(--tone-success-bg)",
    borderColor: "var(--tone-success-border)",
    color: "var(--tone-success-fg)",
  },
  warning: {
    backgroundColor: "var(--tone-warning-bg)",
    borderColor: "var(--tone-warning-border)",
    color: "var(--tone-warning-fg)",
  },
  danger: {
    backgroundColor: "var(--tone-danger-bg)",
    borderColor: "var(--tone-danger-border)",
    color: "var(--tone-danger-fg)",
  },
};

export function StatusBadge({
  label,
  tone = "neutral",
  mono = false,
  showIcon = true,
}: {
  label: string;
  tone?: Tone;
  mono?: boolean;
  /** Set false where the badge sits inside an already-iconed row. */
  showIcon?: boolean;
}) {
  const Icon = showIcon ? iconForStatus(label) : null;
  return (
    <span
      style={TONE_STYLE_MAP[tone]}
      className={cn(
        "inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-medium leading-4",
        mono && "tabular-nums"
      )}
    >
      {Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
      {label}
    </span>
  );
}

export function toneForStatus(status: string): Tone {
  const s = status.toUpperCase();
  if (
    [
      "VERIFIED",
      "ACCEPTED",
      "ACTIVE",
      "APPROVED",
      "COMMITTED",
      "REGISTERED",
      "COMPLETED",
      "RESOLVED",
      "OK",
      "TRUE",
      "VALID",
      "VALID_AT_TIME",
    ].includes(s)
  ) {
    return "success";
  }
  if (
    [
      "PENDING",
      "PENDING_SETHU",
      "QUEUED",
      "REQUESTED",
      "SUSPENDED",
      "IN_REVIEW",
      "IN_TRANSIT",
      "DISPATCHED",
      "RATE_LIMITED",
      "DEGRADED",
      "CHECKING",
    ].includes(s)
  ) {
    return "warning";
  }
  if (
    [
      "REVOKED",
      "REJECTED",
      "DISPUTED",
      "EXPIRED",
      "FAILED",
      "CRITICAL",
      "HIGH",
      "OPEN",
      "KEY_PAUSED",
      "UNREACHABLE",
      "DEAD_LETTER",
      "BROKEN",
      "EXCURSION",
      "INVALID",
    ].includes(s)
  ) {
    return "danger";
  }
  if (
    [
      "PROCESSING",
      "TESTED",
      "RESULT_PUBLISHED",
      "SEALED",
      "COLLECTED",
      "RECEIVED",
    ].includes(s)
  ) {
    return "info";
  }
  return "neutral";
}

export function Button({
  children,
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
}) {
  const styles = {
    primary:
      "border-2 border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-ink)] hover:bg-[var(--color-accent-hover)]",
    secondary:
      "border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]",
    danger:
      "border-2 border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] text-[var(--tone-danger-fg)] hover:opacity-90",
    ghost:
      "border-2 border-transparent bg-transparent text-[var(--color-ink-2)] hover:bg-[var(--color-paper-2)]",
  };
  return (
    <button
      {...props}
      className={cn(
        "wayfind-btn inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45",
        styles[variant],
        className
      )}
    >
      {children}
    </button>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4" aria-busy="true" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-9 w-full border border-[var(--color-rule)] bg-[var(--color-paper-2)] opacity-75"
        />
      ))}
    </div>
  );
}

export const INPUT_CLASS =
  "w-full border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-2.5 py-1.5 text-xs text-[var(--color-ink)] placeholder:text-[var(--color-muted)]";
