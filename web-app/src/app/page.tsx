import { ThemeToggle } from "@/components/theme-toggle";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Fingerprint,
  GitBranch,
  KeyRound,
  Layers,
  Lock,
  QrCode,
  ScanLine,
  ShieldCheck,
  Timer,
} from "lucide-react";
import { TracewellLockup } from "@/components/brand/tracewell-mark";
import { LiquidLens } from "@/components/brand/liquid-lens";
import { FlipText } from "@/components/ui/flip-text";
import { HairlineCustodyFigure } from "@/components/hero/hairline-custody-figure";
import { BuiltWith } from "@/components/landing/built-with";
import { HeroIntro, HeroItem } from "@/components/landing/hero-intro";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Reveal } from "@/components/motion/reveal";

/* Every figure below is read from the implementation, not estimated:
   11 lifecycle stages (custody/lifecycle.ts), 10 error rules (errors/rules.ts),
   12 sample types and 5 categories (prisma/seed-config.ts), 6 roles (schema.prisma). */

const LIFECYCLE = [
  "REGISTERED",
  "COLLECTED",
  "SEALED",
  "DISPATCHED",
  "IN_TRANSIT",
  "RECEIVED",
  "VERIFIED",
  "PROCESSING",
  "TESTED",
  "RESULT_PUBLISHED",
  "ARCHIVED",
] as const;

const ERROR_RULES = [
  {
    code: "01",
    name: "Sample ID mismatch",
    detail: "A scanned code that does not match the expected sample is refused.",
  },
  {
    code: "02",
    name: "Duplicate registration",
    detail: "Similar samples are flagged, never silently merged.",
  },
  {
    code: "03",
    name: "Missing acknowledgement",
    detail: "A sample cannot advance without the receiver's explicit acceptance.",
  },
  {
    code: "04",
    name: "Broken seal",
    detail: "A compromised or substituted seal blocks reception and testing.",
  },
  {
    code: "05",
    name: "Invalid lifecycle transition",
    detail: "Stages cannot be skipped or reversed.",
  },
  {
    code: "06",
    name: "Unsuitable storage",
    detail: "Thermal excursions raise an incident against the configured range.",
  },
  {
    code: "07",
    name: "Unauthorised organisation",
    detail: "Only authorised, active organisations may hold custody.",
  },
  {
    code: "08",
    name: "Missing evidence",
    detail: "Mandatory evidence per stage is enforced before the transition.",
  },
  {
    code: "09",
    name: "Duplicate actions",
    detail: "Idempotency keys stop a double submit from writing twice.",
  },
  {
    code: "10",
    name: "Lineage inconsistency",
    detail: "A compromised parent cannot be split into child aliquots.",
  },
] as const;

const CAPABILITIES = [
  {
    icon: Fingerprint,
    title: "Universal sample identity",
    body: "One configurable engine across healthcare, environmental, food safety, pharmaceuticals and forensics. Twelve sample types, five categories, opaque QR resolution.",
    meta: "12 types · 5 categories",
  },
  {
    icon: GitBranch,
    title: "Two-party handover",
    body: "Custody moves only after the receiver scans the transfer QR and acknowledges. Transport pickup is a separate, auditable step.",
    meta: "PENDING → ACCEPTED",
  },
  {
    icon: ShieldCheck,
    title: "Ten-rule error prevention",
    body: "Every blocked mistake is recorded as an incident with what went wrong, why it was blocked, and how to resolve it.",
    meta: "10 rules · 3-part incident",
  },
  {
    icon: KeyRound,
    title: "Independent Sethu proof",
    body: "Asset history, proof bundles and selective-disclosure credentials verified with a fresh single-use nonce. Zero PII on chain.",
    meta: "DID · VC · nonce",
  },
] as const;

const TRUST_CHAIN = [
  {
    icon: ScanLine,
    label: "Capture",
    detail: "Opaque QR token, never a guessable sample code.",
    proof: "twq_8Kx2…  opaque",
  },
  {
    icon: Lock,
    label: "Encrypt",
    detail: "AES-256-GCM at rest; SHA-256 digest recorded on upload.",
    proof: "sha256 9f2c…e41a",
  },
  {
    icon: Layers,
    label: "Chain",
    detail: "Append-only events, each hashing the one before it.",
    proof: "prev → a41e…07bd",
  },
  {
    icon: Timer,
    label: "Verify",
    detail: "Digest re-checked on every download; mismatch is a hard failure.",
    proof: "anchored on Sethu",
  },
] as const;

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[var(--color-paper)] text-[var(--color-ink)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:border-2 focus:border-[var(--color-ink-rule)] focus:bg-[var(--color-paper-3)] focus:px-3 focus:py-2 focus:text-xs focus:font-bold"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)]">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" aria-label="TRACEWELL home">
            {/* Larger logo on the homepage: 56px from the sm breakpoint; 44px on phones,
                without the subtitle so the logo and sign-in button share one row. */}
            <span className="sm:hidden">
              <TracewellLockup size={44} subtitle={null} priority large />
            </span>
            <span className="hidden sm:block">
              <TracewellLockup size={56} subtitle="Digital Evidence Twin" priority large />
            </span>
          </Link>
          <nav className="flex items-center gap-2" aria-label="Primary">
            <ThemeToggle />
            <Link
              href="/verify"
              className="wayfind-btn hidden border-2 border-[var(--color-ink-rule)] px-3 py-1.5 text-xs font-bold text-[var(--color-ink)] hover:bg-[var(--color-paper-2)] sm:inline-block"
            >
              Public verification
            </Link>
            <Link
              href="/login"
              className="wayfind-btn inline-flex items-center gap-1.5 border-2 border-[var(--color-accent)] bg-[var(--color-accent)] px-3.5 py-1.5 text-xs font-bold text-[var(--color-accent-ink)] hover:bg-[var(--color-accent-hover)]"
            >
              Operator sign in
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </nav>
        </div>
      </header>

      <main id="main">
        {/* Hero: asymmetric editorial split, the figure carries the right column */}
        <section className="relative isolate overflow-hidden border-b-2 border-[var(--color-ink-rule)]">
          <div aria-hidden="true" className="tw-hero-wash pointer-events-none absolute inset-0 -z-10" />
          <LiquidLens at={{ x: 0.41, y: 0.44 }} size={112} />
          <div className="mx-auto grid max-w-[1180px] gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-14">
            <div className="min-w-0 lg:col-span-6">
              <HeroIntro>
              <HeroItem className="flex items-center gap-2 text-[11px] font-medium text-[var(--color-muted)]">
                <span className="inline-block h-1.5 w-1.5 bg-[var(--color-accent)]" />
                Chain of custody for physical samples
              </HeroItem>

              <HeroItem>
              <h1 className="mt-4 break-words text-[2.1rem] font-extrabold leading-[0.98] tracking-[-0.035em] text-[var(--color-ink)] sm:text-[3.1rem]">
                Right sample.
                <br />
                Right process.
                <br />
                <span className="text-[var(--color-accent)]">
                  <FlipText delay={0.5}>Verifiable proof.</FlipText>
                </span>
              </h1>
              </HeroItem>

              <HeroItem>
              <p className="mt-5 max-w-lg text-sm leading-6 text-[var(--color-ink-2)]">
                An append-only record of who held each sample and what was
                measured.
              </p>
              </HeroItem>

              <HeroItem className="mt-6 flex flex-wrap gap-2.5">
                <Link
                  href="/dashboard"
                  className="wayfind-btn inline-flex items-center gap-2 border-2 border-[var(--color-accent)] bg-[var(--color-accent)] px-4 py-2.5 text-xs font-extrabold text-[var(--color-accent-ink)] hover:bg-[var(--color-accent-hover)]"
                >
                  Open operations console
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/verify"
                  className="wayfind-btn inline-flex items-center gap-2 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-4 py-2.5 text-xs font-extrabold text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  Verify a proof reference
                </Link>
              </HeroItem>

              <HeroItem>
              <dl className="mt-8 grid grid-cols-2 gap-x-4 gap-y-3 border-t-2 border-[var(--color-ink-rule)] pt-4 sm:grid-cols-4">
                {[
                  ["11", "lifecycle stages"],
                  ["10", "error rules"],
                  ["12", "sample types"],
                  ["6", "operator roles"],
                ].map(([value, label]) => (
                  <div key={label}>
                    <dt className="sr-only">{label}</dt>
                    <dd>
                      <span className="wayfind-figure block text-2xl font-extrabold leading-none text-[var(--color-ink)]">
                        {value}
                      </span>
                      <span className="mt-1 block text-[11px] leading-tight text-[var(--color-muted)]">
                        {label}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
              </HeroItem>
              </HeroIntro>
            </div>

            <Reveal className="tw-glass min-w-0 p-2 sm:p-3 lg:col-span-6" y={18} delay={0.15}>
              <HairlineCustodyFigure />
            </Reveal>
          </div>
        </section>

        <BuiltWith />

        {/* Lifecycle band: the 11 stages as a technical strip */}
        <section
          aria-labelledby="lifecycle-heading"
          className="border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)]"
        >
          <div className="mx-auto max-w-[1180px] px-4 py-8 sm:px-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="lifecycle-heading"
                className="text-sm font-extrabold tracking-tight text-[var(--color-ink)]"
              >
                One sample, eleven enforced stages
              </h2>
              <span className="text-[11px] text-[var(--color-muted)]">
                Transitions validated server-side, never in the browser
              </span>
            </div>
            <ol className="mt-4 grid grid-cols-2 overflow-hidden border-2 border-[var(--color-ink-rule)] sm:grid-cols-3 lg:grid-cols-11">
              {LIFECYCLE.map((stage, i) => (
                <li
                  key={stage}
                  className="tw-stage flex flex-col gap-1 border-b border-r border-[var(--color-rule)] bg-[var(--color-paper-3)] px-2.5 py-2.5"
                >
                  <span className="wayfind-figure text-[10px] font-extrabold text-[var(--color-accent)]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="text-[10px] font-bold leading-tight text-[var(--color-ink)]">
                    {stage.replace(/_/g, " ")}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <HowItWorks />

        {/* Capabilities: asymmetric 4/8 split, not four equal cards */}
        <section
          aria-labelledby="capabilities-heading"
          className="border-b-2 border-[var(--color-ink-rule)]"
        >
          <div className="mx-auto max-w-[1180px] px-4 py-10 sm:px-6">
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <h2
                  id="capabilities-heading"
                  className="text-2xl font-extrabold leading-tight tracking-[-0.02em] text-[var(--color-ink)]"
                >
                  What the platform actually enforces
                </h2>
                <p className="mt-3 text-xs leading-5 text-[var(--color-muted)]">
                  Not a dashboard over a spreadsheet. Each guarantee below is a
                  server-side rule with a test behind it.
                </p>
                <Link
                  href="/login"
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-accent)] hover:underline"
                >
                  Explore the console
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <Reveal className="grid gap-px border-2 border-[var(--color-ink-rule)] bg-[var(--color-ink-rule)] sm:grid-cols-2 lg:col-span-8">
                {CAPABILITIES.map((cap) => {
                  const Icon = cap.icon;
                  return (
                    <article
                      key={cap.title}
                      tabIndex={0}
                      className="tw-trust-card flex flex-col bg-[var(--color-paper-3)] p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="tw-seal relative flex h-6 w-6 shrink-0 items-center justify-center">
                          <Icon className="h-4 w-4 text-[var(--color-accent)]" />
                        </span>
                        <span className="tw-meta text-[10px] font-medium text-[var(--color-muted)]">
                          {cap.meta}
                        </span>
                      </div>
                      <h3 className="mt-3 text-sm font-bold text-[var(--color-ink)]">
                        {cap.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-5 text-[var(--color-muted)]">
                        {cap.body}
                      </p>
                    </article>
                  );
                })}
              </Reveal>
            </div>
          </div>
        </section>

        {/* Error rules: dense two-column list with mono codes */}
        <section
          aria-labelledby="rules-heading"
          className="border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)]"
        >
          <div className="mx-auto max-w-[1180px] px-4 py-10 sm:px-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="rules-heading"
                className="text-sm font-extrabold tracking-tight text-[var(--color-ink)]"
              >
                Ten mistakes the system will not let you make
              </h2>
              <span className="text-[11px] text-[var(--color-muted)]">
                Each block writes an incident with a resolution path
              </span>
            </div>
            <ol className="mt-4 grid gap-x-8 gap-y-0 sm:grid-cols-2">
              {ERROR_RULES.map((rule) => (
                <li
                  key={rule.code}
                  className="flex gap-3 border-b border-[var(--color-rule)] py-2.5"
                >
                  <span className="wayfind-figure w-6 shrink-0 text-[11px] font-extrabold text-[var(--color-accent)]">
                    {rule.code}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--color-ink)]">
                      {rule.name}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-4 text-[var(--color-muted)]">
                      {rule.detail}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Trust chain: four steps, horizontal on desktop */}
        <section
          aria-labelledby="trust-heading"
          className="border-b-2 border-[var(--color-ink-rule)]"
        >
          <div className="mx-auto max-w-[1180px] px-4 py-10 sm:px-6">
            <h2
              id="trust-heading"
              className="text-sm font-extrabold tracking-tight text-[var(--color-ink)]"
            >
              How a record stays trustworthy
            </h2>
            <ol className="mt-4 grid gap-px border-2 border-[var(--color-ink-rule)] bg-[var(--color-ink-rule)] sm:grid-cols-2 lg:grid-cols-4">
              {TRUST_CHAIN.map((step, i) => {
                const Icon = step.icon;
                return (
                  <li
                    key={step.label}
                    tabIndex={0}
                    className="tw-trust-step flex flex-col bg-[var(--color-paper-3)] p-4"
                  >
                    <div className="flex items-center justify-between">
                      <Icon className="h-4 w-4 text-[var(--color-accent)]" />
                      <span className="wayfind-figure text-[10px] font-extrabold text-[var(--color-muted)]">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                    </div>
                    <h3 className="mt-3 text-xs font-extrabold text-[var(--color-ink)]">
                      {step.label}
                    </h3>
                    <p className="mt-1 text-[11px] leading-4 text-[var(--color-muted)]">
                      {step.detail}
                    </p>
                    <span className="tw-proof mt-3 inline-flex items-center gap-1.5 self-start font-mono text-[10px] font-bold text-[var(--color-accent)]">
                      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3 w-3">
                        <path className="tw-check" d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
                      </svg>
                      {step.proof}
                    </span>
                    {i < TRUST_CHAIN.length - 1 && <span aria-hidden="true" className="tw-link" />}
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Closing band: same tone as the page, one primary action */}
        <section className="border-t-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] text-[var(--color-ink)]">
          <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-5 px-4 py-10 sm:px-6">
            <div className="min-w-0">
              <h2 className="text-xl font-extrabold leading-tight tracking-[-0.02em] sm:text-2xl">
                Verify a sample without an account.
              </h2>
              <p className="mt-2 max-w-xl text-xs leading-5 opacity-75">
                The public portal discloses custody metadata, SHA-256 digests and
                Sethu proofs only. No private sample data, no operator identities.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/verify"
                className="wayfind-btn inline-flex items-center gap-2 border-2 border-[var(--color-accent)] bg-[var(--color-accent)] px-4 py-2.5 text-xs font-extrabold text-[var(--color-accent-ink)] hover:bg-[var(--color-accent-hover)]"
              >
                <QrCode className="h-3.5 w-3.5" />
                Open verification portal
              </Link>
              <Link
                href="/login"
                className="wayfind-btn inline-flex items-center gap-2 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-4 py-2.5 text-xs font-extrabold text-[var(--color-ink)] hover:bg-[var(--color-paper)]"
              >
                Operator sign in
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)]">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-[11px] text-[var(--color-muted)] sm:px-6">
          <span>TRACEWELL, Digital Evidence Twin</span>
          <nav className="flex items-center gap-4" aria-label="Footer">
            <Link href="/verify" className="hover:text-[var(--color-ink)]">
              Public verification
            </Link>
            <Link href="/login" className="hover:text-[var(--color-ink)]">
              Operator sign in
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
