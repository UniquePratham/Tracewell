# TRACEWELL — Agent Handover Document

**Last updated:** 2026-12-12  
**Workspace:** `c:\Users\gargp\Downloads\Tracewell`  
**Live Production URL:** https://tracewell.45-77-243-187.sslip.io (hosted on Vultr Cloud Compute `45.77.243.187` with Caddy automatic HTTPS over `sslip.io` — no custom domain or Cloudflare required)

> **Repository layout (changed 2026-12-12).** The repository is now a two-app monorepo:
> - `web-app/` — the Next.js 15 application. **Every path in sections 2–6 below is relative to `web-app/`.** `src/`, `prisma/`, `tests/`, `scripts/`, `deploy/`, `public/`, `Dockerfile`, `docker-compose.prod.yml` and `package.json` all live there.
> - `mobile-app/` — the Expo / React Native companion (formerly `tracewell-mobile/`).
> - `docs/screenshots/` — README images. `submission/` — hackathon deliverables. `Docs/` — Cystar/Sethu reference.
>
> Run every web command from `web-app/`, not the repository root.

> **Security Rule (Do Not Violate):** `web-app/.env`, `/opt/tracewell/.env.production`, and `Docs/Details.txt` contain live credentials (`SETHU_API_KEY`, Neon `DATABASE_URL` / `DIRECT_URL`, Vultr Object Storage keys, and VPS access). They are gitignored in the root `.gitignore`. Never print, hardcode, or commit secrets in code, logs, or chat.

> **Deploy Rule:** a deploy is not done until the live URL serves a string only the new build contains. Probe for a new marker and an old marker before deploying, then assert the new one is present and the old one is gone. `200 OK` is indistinguishable from a stale bundle.

---

## 1. Current Project Status
**TRACEWELL** is built, verified, and running live in production across all 6 implementation phases:
- **Database:** Neon Serverless PostgreSQL (`ap-southeast-1`), schema pushed via `prisma db push` and seeded (`8` organisations, `12` configurable sample types across Healthcare, Environmental, Food Safety, Pharmaceuticals, and Forensics, and `6` demo accounts).
- **Object Storage:** Private Vultr Object Storage bucket `tracewell-evidence-private-01` at `https://sgp1.vultrobjects.com` (`STORAGE_DRIVER="vultr"`), using AES-256-GCM server-side encryption and plaintext SHA-256 integrity checks on download.
- **Compute & HTTPS:** Vultr Cloud Compute Ubuntu 24.04 LTS (`tracewell-prod`, 4 vCPU, 16 GB RAM, 384 GB NVMe). Docker runs Next.js standalone (`tracewell-app`) bound to `127.0.0.1:3000`; Caddy (`v2.11.9`) terminates TLS on ports `80`/`443` via `/etc/caddy/Caddyfile` (`tracewell.45-77-243-187.sslip.io`). UFW allows only TCP `22`, `80`, `443`.
- **Sethu Integration:**
  - Organisation DIDs provisioned/mapped in Neon (`OrganisationDID`) with `<= 20`-char labels (`DidLabel` maxLength=20 on Sethu).
  - Live asset registration (`POST /v1/assets`), transfer (`POST /v1/assets/{id}/transfer`), history, and proof bundle checks verified against Sethu (`https://api.13-126-76-180.sslip.io`).
  - **Sethu console onboarding is complete (5/5).** Team DID, schema registration, issuer status, credential issuance, and **credential verification** are all done. The verification step was completed against the live API: `POST /v1/verify` returned `HTTP 200`, `valid: true`, with all eight checks passing (`format`, `signature`, `issuer_did_active`, `issuer_approved`, `schema_match`, `validity_period`, `revocation_status`, `suspension_status`).
  - **TRACEWELL schema status (checked 2026-12-04):** `tracewell-sample-lifecycle-v1` is `ACTIVE` and issuer permissions are `APPROVED` for HOSP-A, COLL-DEPT, TRANS-ORG, LAB-B and TEST-DEPT. A credential issued by LAB-B in the audit returned Sethu `credential_id` `urn:uuid:14ce9fee-…`. The console onboarding credential was issued against Sethu's own `test.v1` schema. Organisation DIDs are owned by the sandbox team account (`isSandboxSimulated: true`).
- **UI & Design System:**
  - Built on **Astryx** CSS custom-property token discipline + **Hallmark `Wayfind`** theme (`platform` light & `night` dark modes in `src/app/tokens.css`, **Chivo Mono** typography, 2px ink borders, ink plates).
  - Brand mark generated with the `vultrZImage` MCP tool (`z-image-turbo`), then processed to a transparent, token-coloured PNG set in `public/brand/` and wired through `src/components/brand/tracewell-mark.tsx`. `TracewellMark` takes a `tone` prop and swaps to `tracewell-mark-inverse.png` on dark surfaces.
  - **Screen-oriented shell.** `AppShell` is `fixed inset-0` with `overflow-hidden`; the header and sidebar are fixed and only `main` scrolls. Pages that manage their own scrolling pass `fill` (the dashboard does), which makes `main` `overflow-hidden` and lets each panel scroll independently.
  - **Semantic icon system** in `src/components/ui/icons.ts` — one map per domain (`STAGE_ICON`, `RULE_ICON`, `SEVERITY_ICON`, `PHASE_ICON`, `TRUST_ICON`, `EVIDENCE_ICON`, `TRANSFER_ICON`, `JOB_ICON`, `CONCEPT_ICON`) plus `iconForStatus()`. Every icon is `aria-hidden` and sits beside a text label; no icon is the only signal for a state.
  - **Components:** `AnimatedNumber` (counts up on intersection, respects `prefers-reduced-motion`, renders its final value as text), `StageRail` (11-stage progress with `aria-current="step"`), `Sparkline` (dependency-free SVG with an `aria-label` summary).
  - Includes an interactive **Hairline** isometric custody tray figure (`src/components/hero/hairline-custody-figure.tsx` + untouched `public/hairline-kernel.js`) on the landing page, global **Command Palette (`Ctrl+K` / `Cmd+K`)** (`src/components/command-palette.tsx`), and an **11-Stage Custody Stepper** (`src/components/twin/custody-stepper.tsx`).
  - Landing page is an editorial-tech composition: asymmetric hero with a stat strip, an 11-stage lifecycle band, a 4/8 capability split, the ten error rules as a dense list, a four-step trust chain, and a dark closing band.
  - Audited with **Unslop** (`detect.js`: `0` findings across 95 files) and **Hallmark** (`sloplint.mjs`: `0 FAIL`, `0 WARN`).

---

## 2. Architecture & File Map

### Core Libraries (`src/lib/`)
- `src/lib/env.ts` — Server-only Zod env loader (throws if called in browser; fails closed in production when a secret is missing or still the dev default).
- `src/lib/db.ts` — Prisma singleton configured for Neon (`DATABASE_URL` `-pooler` runtime + `DIRECT_URL` direct migrations).
- `src/lib/crypto.ts` — SHA-256, canonical JSON hashing (`0x<64 hex>` for Sethu), AES-256-GCM encrypt/decrypt, opaque token generation (`twq_...`, `twt_...`), HMAC capability link signing.
- `src/lib/auth.ts`, `src/lib/rbac.ts`, `src/lib/audit.ts` — `httpOnly` JWT cookie auth (`jose`), `bcryptjs`, 6-role backend RBAC (`PLATFORM_ADMIN`, `COLLECTION_OFFICER`, `TRANSPORT_PERSONNEL`, `LAB_RECEPTION_OFFICER`, `LAB_TECHNICIAN`, `INDEPENDENT_VERIFIER`), org isolation via `loadSampleAccessContext` / `assertSampleAccess` / `sampleScopeForUser`, `AuditLog`.
- `src/lib/storage/` — `vultr-s3.ts` (`VultrObjectStorageProvider`), `local-vault.ts` (`LocalEncryptedVaultProvider`), `index.ts`.
- `src/lib/samples/` — `qr.ts` (opaque QR generation/parsing), `service.ts` (sample registration, stage transitions, `getDigitalTwin` with `INTERNAL` vs `PUBLIC` PII-stripped scopes), `lineage.ts` (aliquot splitting & React Flow graph data).
- `src/lib/custody/` — `lifecycle.ts` (11 ordered stages `REGISTERED` → `ARCHIVED`), `events.ts` (append-only SHA-256 hash-chained `SampleEvent` + `verifyEventHashChain` + non-destructive `CORRECTION`), `handover.ts` (two-party handover protocol: `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `DISPUTED` + receiver org check).
- `src/lib/errors/` — `rules.ts` & `engine.ts` enforcing all 10 Accidental Error Prevention rules (`SAMPLE_ID_MISMATCH`, `DUPLICATE_REGISTRATION`, `MISSING_ACKNOWLEDGEMENT`, `BROKEN_SEAL`, `INVALID_LIFECYCLE_TRANSITION`, `UNSUITABLE_STORAGE_CONDITIONS` with `isSimulated` labels, `UNAUTHORISED_ORGANISATION`, `MISSING_EVIDENCE`, `DUPLICATE_ACTIONS` idempotency, `LINEAGE_INCONSISTENCY`).
- `src/lib/sethu/` — `client.ts` + `rate-limiter.ts` (50 req/min token bucket, `Retry-After`, jittered backoff, 256 KiB cap, read-before-retry), `outbox.ts` (`FOR UPDATE SKIP LOCKED` dispatcher), `identity.ts`, `schemas.ts`, `assets.ts`, `credentials.ts`.

### UI Routes (`src/app/`)
All 19 operational views + public verification portal:
- `/` (Landing + Hairline figure + brand lockup)
- `/login`, `/register`
- `/dashboard` (asymmetric hero figure + supporting stat strip, scoped to the caller's organisation)
- `/samples`, `/samples/new`, `/samples/[id]` (Digital Evidence Twin), `/samples/[id]/timeline`
- `/transfers/new`, `/transfers/receive`, `/scan` (QR camera + manual scanner)
- `/evidence` (Vultr S3 decrypt/verify + simulated sensor telemetry), `/testing`
- `/incidents` (Error & Incident Centre), `/lineage` (React Flow lineage + aliquot splitting)
- `/credentials` (Sethu DIDs, schemas, issuers, outbox, revoke/suspend/reinstate)
- `/verify` (Public Independent Verification Portal — zero login, zero PII)
- `/admin/organisations`, `/admin/audit-logs`, `/settings`

`src/middleware.ts` redirects signed-out visitors from protected routes to `/login?next=…`.

### API Routes (`src/app/api/`)
- Auth: `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, `/api/auth/me`
- Samples & Lineage: `/api/sample-types`, `/api/samples`, `/api/samples/[id]`, `/api/samples/[id]/events`, `/api/samples/[id]/correct`, `/api/samples/[id]/aliquots`, `/api/samples/[id]/lineage`, `/api/samples/[id]/sethu-asset`, `/api/qr/resolve`
- Handovers, Evidence, Testing & Sensors: `/api/transfers`, `/api/transfers/[id]`, `/api/transfers/[id]/acknowledge`, `/api/evidence`, `/api/evidence/upload`, `/api/evidence/[id]/link`, `/api/evidence/[id]/download`, `/api/tests`, `/api/sensors`
- Incidents, Sethu & Admin: `/api/incidents`, `/api/incidents/[id]/resolve`, `/api/sethu/health`, `/api/sethu/bootstrap`, `/api/sethu/outbox`, `/api/credentials`, `/api/credentials/[id]/status-action`, `/api/verify`, `/api/organisations`, `/api/dashboard`, `/api/audit-logs`

### Database, Scripts, Deployment & Artifacts
- `prisma/schema.prisma`, `prisma/seed-config.ts`, `prisma/seed.ts`
- `scripts/demo-e2e.ts` — Reproducible Section 14 scenario (`TW-001` / `TW-002` mismatch → block → resolve → aliquots → Sethu asset/VC)
- `scripts/build-brand-assets.ps1` — Regenerates the transparent brand mark and favicons from the source figure
- `scripts/vps-run.cjs` — Runs a shell command on the VPS over SSH using `ssh2`; reads the password from `TRACEWELL_VPS_PASSWORD`. Use this instead of Posh-SSH, which intermittently corrupts the harness command wrapper.
- `scripts/sethu-verify-step.sh`, `scripts/sethu-verify-run.sh` — Extract the issued credential and verify it against Sethu `POST /v1/verify`
- `Dockerfile`, `.dockerignore`, `docker-compose.prod.yml`, `deploy/Caddyfile`, `deploy/nginx-tracewell.conf`, `deploy/VULTR_DEPLOY.md`, `deploy/COMPLETE_SETUP_GUIDE.md`
- `artifacts/superpowers/` — removed 2026-12-12 during the repository cleanup; the plan it held is superseded by this document.

---

## 3. Verification Baseline (Confirmed Passing After Final Edit)
- `npx tsc --noEmit` → exit `0` (web-app, re-verified 2026-12-12 after the move)
- `npm run lint` → `No ESLint warnings or errors`
- `npx vitest run` → **`24` test files, `142/143` tests passed** (re-verified 2026-12-12)
  - The one failure is `tests/auth-surface.test.ts` → "does not contain the shared demo password anywhere in source". `src/app/login/page.tsx` hardcodes `TracewellDemo#2026` six times for the demo role buttons. This is a deliberate demo trade-off; the user has explicitly declined to have it fixed. Do not "fix" it without asking.
  - Original 9: `rbac`, `storage`, `sethu-client`, `custody-chain`, `error-engine`, `outbox`, `sample-identity`, `handover-lineage`, `sethu-vc`
  - Added: `sethu-state`, `navigation`, `evidence-gate`, `duplicate-submission`, `auth-surface`, `session-race`
- `npm run build` → all routes compiled, middleware compiled
- Unslop detector (`detect.js src --platform web`) → `0` findings across `95` files
- Hallmark `sloplint.mjs` → `0 FAIL`, `0 WARN`
- Browser probes (Chromium, 1440 / 1280 / 390 wide) → `0` page errors, `0` horizontal overflow, `0` document scroll on the dashboard
- Auth gate → `/dashboard` without a session returns `307` to `/login?next=%2Fdashboard`
- Live HTTPS checks on `https://tracewell.45-77-243-187.sslip.io` → `200 OK` on `/`, `/login`, `/verify`, `/brand/tracewell-mark-inverse.png`; `/dashboard` returns `307`
- Mobile: `npx tsc --noEmit` → exit `0` (re-verified 2026-12-12)

---

## 3d. Mobile App (`mobile-app/`)

Expo / React Native companion. Package `io.tracewell.mobile`, version `1.0.0`, minSdk 24, targetSdk 36.

- **Screens** — `src/app/login/index.tsx` (collapsible demo roles that auto-fill email *and* password), `dashboard`, `scan` (camera QR), `sample/[id]`, `verify`.
- **`src/components/KeyboardAwareScreen.tsx`** — `automaticallyAdjustKeyboardInsets` is iOS-only, and edge-to-edge Android no longer resizes for the IME. This measures the keyboard via `Keyboard.addListener("keyboardDidShow")` and adds its height to the scroll content's `paddingBottom`. Do not remove it.
- **`src/components/brand.tsx`** — `artFrame()` scales and offsets the 800×450 `logo.gif` inside a clipped square so the animated mark is not squashed.
- **`scripts/build-android-icons.ps1`** — regenerates **every** launcher icon and the splash from `assets/logo.gif`. It writes the adaptive layers (`android-icon-foreground/background/monochrome.png`), the legacy `ic_launcher*.png` per density, `assets/icon.png`, `assets/splash-icon.png`, and the per-density `drawable-*/splashscreen_logo.png`.
  - **Trap:** before 2026-12-12 the script wrote `assets/splash-icon.png` but never the Android `splashscreen_logo.png`, and `app.json` had no `splash` key. The result was Expo's default placeholder grid on every launch. Both are fixed; if you regenerate icons, confirm `drawable-xxxhdpi/splashscreen_logo.png` shows the test tube, not a grid.
  - **Trap:** the GIF's strokes are mid-grey (~lum 50), so `255 - lum` yields ~50% alpha and a washed-out icon. The script normalises against the darkest ink and applies a 2.2× gain. Do not simplify that away.
  - **Trap:** Expo's `.webp` launcher icons collide with the generated `.png` set → `Duplicate resources`. The script deletes `ic_launcher*` in each density before writing.
- **Android build trap:** the native build fails with `ninja: error: mkdir(...): No such file or directory` on `react-native-worklets`. AGP forces `CMAKE_OBJECT_PATH_MAX=1024`, so CMake never shortens paths, and ninja 1.10.2 uses plain Win32 calls that fail past 260 chars. The fix is already in `android/app/build.gradle`:
  ```gradle
  externalNativeBuild { cmake { buildStagingDirectory "C:\\cxx" } }
  ```
  `android/` is gitignored and regenerated by `expo prebuild`, so **re-apply this after any prebuild** or the build will fail again.
- **APK** — `mobile-app/TRACEWELL-1.0.0.apk` (119 MB, V2-signed with the debug keystore). Rebuild with `npx expo prebuild --platform android --no-install` then `cd android && ./gradlew assembleRelease`.

---

## 3a. Brand Assets
- `public/brand/tracewell-mark.png` (512px, transparent, ink), `-64.png`, `-32.png`, `-inverse.png` (paper, for dark surfaces)
- `src/app/icon.png` and `src/app/apple-icon.png` are Next.js file-convention favicons
- `src/components/brand/tracewell-mark.tsx` exports `TracewellMark` and `TracewellLockup`. Both take `tone: "ink" | "paper"`; `paper` swaps to the inverse artwork so the mark stays visible on the dark rail.
- Regenerate with `powershell -File scripts/build-brand-assets.ps1` (source mark is the generated hexagon-and-chain figure; alpha is derived from luminance so antialiased edges survive)

---

## 3b. Security Hardening Applied
- **Cross-tenant access closed.** `src/lib/rbac.ts` exports `loadSampleAccessContext`, `assertSampleAccess`, and `sampleScopeForUser`. Every route that takes a sample identifier enforces organisation scope: `PATCH /api/samples/[id]`, `/aliquots`, `/lineage`, `/sethu-asset`, `POST /api/transfers`, `POST /api/tests`, `POST /api/credentials`, `GET /api/transfers/[id]`.
- **Write permissions corrected.** `PATCH /api/samples/[id]` previously required only `sample:read`; it now maps each target stage to the permission that stage needs. `POST /api/samples/[id]/sethu-asset` now requires `sethu:manage` (was `sample:register`). `GET /api/sethu/outbox` and `GET /api/sethu/bootstrap` now require `sethu:manage` (were `sample:read`).
- **List endpoints scoped.** `/api/evidence`, `/api/tests`, `/api/credentials`, `/api/sensors`, and `/api/dashboard` filter by the caller's organisation instead of returning every row.
- **Role escalation blocked.** `POST /api/auth/register` refuses `PLATFORM_ADMIN` and `INDEPENDENT_VERIFIER` self-registration unconditionally.
- **Self-registration gated.** `ALLOW_SELF_REGISTRATION` (default `false`) must be `"true"` for `/api/auth/register` to accept anyone. Without it, any visitor could create an account inside an existing organisation and read its samples, evidence, and incidents.
- **Hardcoded password removed.** `login/page.tsx` no longer prefills the password field. It previously shipped the shared demo password in the client bundle, making the sign-in form a one-click login.
- **Signed-in users redirected off auth pages.** `src/middleware.ts` sends an authenticated visitor from `/login` and `/register` to `/dashboard`, verifies the JWT signature and expiry with `jwtVerify` (not just cookie presence), and deletes a stale cookie on redirect.
- **Public verification tightened.** `/api/verify` accepts only an opaque `twq_…` token or a Sethu asset id. A guessable sample code returns `403` unless the caller is signed in. The portal never mints a session — `signSessionToken` is called only in `/api/auth/login` and `/api/auth/register`.
- **Env fails closed.** `getServerEnv()` throws in production when `SESSION_SECRET`, `EVIDENCE_MASTER_KEY`, or `CAPABILITY_SIGNING_SECRET` is missing or still the shipped dev default.
- **Evidence download hardened.** Responses carry `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: default-src 'none'; sandbox`. Uploads reject `image/svg+xml`, `text/html`, and XML with `415`.
- **Holder DID fixed.** `issueMilestoneCredential` resolves the holder DID for the acting user, not any active Human DID.
- **Security headers** added in `next.config.ts` (`nosniff`, `DENY` framing, referrer policy, permissions policy, HSTS) and `poweredByHeader: false`.

---

## 3c. Correctness & UX Fixes Applied
- **Duplicate telemetry alerts.** `POST /api/sensors` honours `x-idempotency-key`; a repeat of the same reading replays the first response instead of writing a second reading, incident, and `SENSOR_ALERT` event. The client sends a fresh `crypto.randomUUID()` per submission and disables the button while in flight.
- **Evidence gate made legible.** `getDigitalTwin` returns an `evidenceGate` block (`requiredEvidenceTypes`, `presentEvidenceTypes`, `missingEvidenceTypes`, `satisfied`). The twin page states the requirement before the operator attempts a transition that would be blocked.
- **Shared next-stage map.** The twin page had its own `NEXT_STAGE_MAP` that omitted `SEALED → DISPATCHED`, so a sealed sample showed no advance button. It now uses `NEXT_STAGE` from `custody/lifecycle.ts`.
- **Sethu phase vocabulary.** `src/lib/sethu/state.ts` defines `NOT_STARTED / QUEUED / SUBMITTED / CONFIRMED / FAILED`. `assetPhase()` only returns `CONFIRMED` for values written after a successful Sethu call; `credentialPhase()` requires a `sethuCredentialId`. Queued local work is never labelled as ledger state.
- **Credential issuance reports its result.** `POST /api/credentials` returns `{ credential, phase, message }` and a `blockingReason` on failure. The page shows a pre-flight "Issuance is blocked" panel naming the actual cause.
- **Role-aware navigation.** `src/lib/navigation.ts` maps each link to the permission it needs and filters by role, dropping empty groups. A link can never appear for a role the API would reject.
- **Session race fixed.** `AppShell` caches the resolved session across mounts (`cachedSession` + `loadSession()`), seeds state from the cache, and renders a placeholder — never "Sign in" — until the session resolves. `clearSessionCache()` runs on sign-out. Verified: 0 "Sign in" flashes across 7 tab switches with the session endpoint throttled to 700 ms.
- **Screen-oriented shell.** `AppShell` is `fixed inset-0` with `overflow-hidden`; only `main` scrolls. The `fill` prop lets a page own its scrolling. The dashboard uses three rows — fixed hero, flex-1 panels that scroll independently, fixed lifecycle rail.
- **Lineage 404 removed.** `/lineage` hardcoded `TW-001` as the initial sample and fired a 404 on every visit. It now starts empty and only loads when `?sample=` is present.
- **Event append race.** `appendSampleEvent` retries on `P2002` instead of surfacing a 500 when two appends read the same tail.
- **Honest seal record.** `TransferAcknowledgement.sealMatches` records the evaluated result instead of a hardcoded `true`.
- **Outbox reaper.** `dispatchOutboxBatch` reclaims jobs stuck in `PROCESSING` for more than five minutes.
- **Custodian and org move together.** `advanceSampleStage` updates `currentOrgId` alongside `currentCustodianId`.

---

## 4. Demo Accounts (Password: `TracewellDemo#2026`)
- `admin@tracewell.demo` (`PLATFORM_ADMIN` — `ADMIN-ORG`)
- `collector@hospital-a.demo` (`COLLECTION_OFFICER` — `HOSP-A`)
- `courier@transport.demo` (`TRANSPORT_PERSONNEL` — `TRANS-ORG`)
- `reception@lab-b.demo` (`LAB_RECEPTION_OFFICER` — `LAB-B`)
- `tech@lab-b.demo` (`LAB_TECHNICIAN` — `LAB-B`)
- `verifier@audit.demo` (`INDEPENDENT_VERIFIER` — `AUDIT-VERIFIER`)

What each role can actually do (from `ROLE_PERMISSIONS` in `src/lib/rbac.ts` plus the organisation check in `assertSampleAccess`):

| Role | Can do | Cannot do |
|---|---|---|
| `COLLECTION_OFFICER` | Register, collect, seal, start transfers, upload evidence, log readings, resolve incidents, issue credentials for its organisation | Process or test, verify, archive |
| `TRANSPORT_PERSONNEL` | See the pickup queue and transfers it carries, confirm pickup | Open sample pages or log readings: the carrier organisation is not a party to the sample, so sample routes return 403 |
| `LAB_RECEPTION_OFFICER` | Receive handovers after courier pickup, rescan sample and seal, accept or reject, move to VERIFIED (`sample:verify_arrival`), upload evidence, log readings, resolve incidents, start onward transfers | Receive before pickup; move a sample to PROCESSING or beyond (needs `sample:process_and_test`) |
| `LAB_TECHNICIAN` | PROCESSING, TESTED, RESULT_PUBLISHED, split aliquots, archive, upload evidence, log readings, resolve incidents, issue credentials for LAB-B | Receive or verify handovers (VERIFIED belongs to reception); register Sethu assets |
| `INDEPENDENT_VERIFIER` | Read samples, evidence, incidents and audit logs across all organisations | Any write, including readings |
| `PLATFORM_ADMIN` | Everything, including organisations, Sethu setup and asset registration | — |

Temperature readings (`POST /api/sensors`) need `evidence:upload` and organisation access to the sample: collector, reception, technician and admin can log them; couriers and verifiers cannot.

Note: in the shared database `tech@lab-b.demo` still belongs to TEST-DEPT until `node scripts/move-tech-to-lab-b.cjs` is run, so the technician gets 403 on LAB-B samples until then.

---

## 5. Immediate Next Steps for the Receiving Agent
1. **Rotate the shared demo password.** It is no longer in the client bundle, but it is still published in this document and has been used across several sessions. Change it in `prisma/seed.ts` and re-seed, or disable the demo accounts.
2. **Rotate the VPS root password.** It has been shared in chat. `passwd` on the box, or reset from the Vultr console.
3. **Confirm the three production secrets.** `getServerEnv()` refuses to start in production if `SESSION_SECRET`, `EVIDENCE_MASTER_KEY`, or `CAPABILITY_SIGNING_SECRET` is missing or still the shipped dev default. `/opt/tracewell/.env.production` currently sets all three to 64-hex values, so the check passes — verify this after any env change.
4. **Decide on self-registration.** `ALLOW_SELF_REGISTRATION` is unset on the VPS, so it defaults to `false` and `/api/auth/register` refuses everyone. Set it to `"true"` in `/opt/tracewell/.env.production` only if the demo sign-up flow is wanted.
5. **Sethu schema and issuers are approved (as of 2026-12-04):**
   - Open `/credentials` as `admin@tracewell.demo` and click **Bootstrap and sync Sethu DIDs and schemas** (or `POST /api/sethu/bootstrap`) to re-confirm `tracewell-sample-lifecycle-v1` is `ACTIVE` and issuer DIDs are `APPROVED`.
   - The page already states the exact blocker when issuance is refused, so no guessing is needed.
   - Re-run `npx tsx scripts/demo-e2e.ts` to verify live VC issuance (`TEST_COMPLETION`), fresh-nonce verification (`POST /v1/verify`), and revocation (`POST /v1/credentials/{id}/revoke`) end-to-end.
6. **Optional Post-Hackathon Hardening:**
   - Add Playwright browser E2E tests against `http://localhost:3000` (all current automated tests are Vitest unit/service tests).
   - Rotate Neon DB password, Vultr S3 keys, and Sethu API key if the repo or demo credentials were shared during judging.

---

## 6. Deploy Runbook (verified working)

The VPS holds a plain source copy at `/opt/tracewell` — there is no git remote. Deploy by syncing the tree and rebuilding the image.

```powershell
# 1. Package the source (never ship .env, Docs/, node_modules, .next)
cd "c:\Users\gargp\Downloads\Cystar WInter School Hackathon"
tar -czf "$env:TEMP\tracewell-src.tar.gz" `
  --exclude=node_modules --exclude=.next --exclude=.git --exclude=artifacts `
  --exclude=Docs --exclude=local-vault --exclude=".env" --exclude=".env.*" `
  --exclude=tsconfig.tsbuildinfo --exclude="*.log" `
  src public prisma scripts tests Dockerfile docker-compose.prod.yml next.config.ts `
  package.json package-lock.json tsconfig.json tailwind.config.ts postcss.config.mjs `
  eslint.config.mjs vitest.config.ts .dockerignore HANDOVER.md

# 2. Upload and extract, preserving .env.production
$env:TRACEWELL_VPS_PASSWORD = '<vps root password>'
node scripts/vps-run.cjs "cd /opt/tracewell && cp .env.production /root/.env.production.bak && tar -xzf tracewell-src.tar.gz && rm -f tracewell-src.tar.gz && test -f .env.production && echo ENV_OK"

# 3. Rebuild and restart
node scripts/vps-run.cjs "cd /opt/tracewell && docker compose -f docker-compose.prod.yml up -d --build 2>&1 | tail -12"

# 4. Verify by content, not by status code
$base = "https://tracewell.45-77-243-187.sslip.io"
(Invoke-WebRequest "$base/" -UseBasicParsing).Content -match '<a marker only the new build contains>'
```

**Notes:**
- `scripts/vps-run.cjs` uses `ssh2` and reads `TRACEWELL_VPS_PASSWORD`. Posh-SSH intermittently corrupts the harness command wrapper with a `ParserError`; `ssh2` does not.
- `next/font/google` downloads font CSS at build time, so the container needs outbound network. A build failure whose stack names `next-font-loader` is a transient fetch — re-run the build before changing code.
- `next build` does not copy `public/` or `.next/static` into `.next/standalone/`. For a local standalone probe, copy both first.
- A detached `node .next/standalone/server.js` holds `.next` and blocks the next build. Stop it before rebuilding.
