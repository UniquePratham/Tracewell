# TraceWell

**Tamper-evident chain of custody for laboratory samples.**

TraceWell follows a physical sample — a blood draw, a water sample, a forensic swab, a drug batch — from the moment it is collected to the moment its result is published, and makes every handover, reading and test provable after the fact.

Built by **Team C4E** for the **Cystar Winter School Hackathon 2026**, on top of the **Sethu** trust layer (DIDs, asset registry and verifiable credentials).

> **Result: top 6 of 13 teams.** TraceWell placed in the top six at the Cystar Winter School Hackathon 2026.

| | |
|---|---|
| **Public verification** (no login) | `/verify` — no account, no private data |
| **Android APK** | [`mobile-app/TRACEWELL-1.0.0-arm64.apk`](mobile-app/TRACEWELL-1.0.0-arm64.apk) — 41 MB, arm64 |
| **Pitch deck** | [`submission/TraceWell-C4E.pptx`](submission/TraceWell-C4E.pptx) |

> **Note:** the demo instance has been taken down. Run the app locally (see [Running locally](#running-locally)) to try it.

---

## Screenshots

### Landing page

The interactive custody rack responds to the pointer, and the lifecycle rail shows all eleven stages.

![Landing page](docs/screenshots/01-home-hero.png)

### Public verification — no account needed

Anyone holding a sample's QR label can check its custody history, chain integrity and evidence hashes. Personal data and operator identities are never shown.

![Public verification](docs/screenshots/02-verify.png)

### Sign in

Six demo roles, one tap away.

![Sign in](docs/screenshots/03-login.png)

### Operator dashboard

Live figures, 14-day custody activity, and the stage mix across the organisation's samples.

![Dashboard](docs/screenshots/04-dashboard.png)

### Sample registry

Every sample the signed-in organisation has handled, with its current stage, seal and Sethu state.

![Sample registry](docs/screenshots/05-samples.png)

### Digital Evidence Twin

The full custody history of one sample: the eleven-stage sequence, active error-prevention alerts, identity and seal, and the Sethu trust state.

![Digital Evidence Twin](docs/screenshots/06-sample-twin.png)

### Two-party handovers

Nothing moves until the receiver scans the sample and the seal.

![Two-party handovers](docs/screenshots/07-transfers.png)

### Incident centre

Every blocked action opens an incident explaining what went wrong, why it was blocked, and how to resolve it.

![Incident centre](docs/screenshots/08-incidents.png)

### Evidence vault

Files are encrypted with AES-256-GCM before they reach object storage, and their SHA-256 is checked again on every download.

![Evidence vault](docs/screenshots/09-evidence.png)

### Sethu credentials

Milestones are issued as verifiable credentials that can be checked with a fresh single-use nonce, and revoked.

![Sethu credentials](docs/screenshots/11-credentials.png)

### Dark theme

![Dark theme](docs/screenshots/10-home-dark.png)

---

## The problem

When a sample changes hands, the record of that handover usually lives on paper or inside one lab's database. A swapped label, a broken seal, a cold box left in the sun, or a step skipped under pressure can invalidate a test result — and nobody outside that lab can check what actually happened.

## What TraceWell does

1. **Every sample gets an opaque QR code.** The code carries a random token, not the sample ID, so a photograph of a label leaks nothing.
2. **Eleven lifecycle stages, enforced.** `REGISTERED → COLLECTED → SEALED → DISPATCHED → IN_TRANSIT → RECEIVED → VERIFIED → PROCESSING → TESTED → RESULT_PUBLISHED → ARCHIVED`. A sample cannot skip a stage or move backwards.
3. **Two-party handovers.** The sender creates a transfer, the courier scans it on pickup, and the receiving lab scans the sample and seal again before custody moves. A mismatch is blocked, not merely logged.
4. **Hash-chained custody log.** Each event stores the SHA-256 of the previous one, so editing or deleting any past event breaks the chain visibly. Mistakes are fixed by appending a `CORRECTION` event, never by rewriting history.
5. **Ten accidental-error rules** stop common mistakes before they are recorded: sample ID mismatch, duplicate registration, missing acknowledgement, broken seal, invalid stage transition, storage temperature excursion, unauthorised organisation, missing mandatory evidence, duplicate actions (double clicks) and lineage inconsistency. Each blocked action opens an incident.
6. **Encrypted evidence vault.** Photographs, seal images, calibration records and test reports are encrypted with AES-256-GCM before they reach object storage, and their SHA-256 is checked again on every download.
7. **Aliquots and lineage.** A sample can be split into child aliquots, and the full family tree is shown as a graph.
8. **Sethu anchoring.** Organisations get DIDs, each sample is registered as a Sethu asset, custody transfers are mirrored there, and milestones are issued as verifiable credentials that can be checked with a fresh nonce and revoked.
9. **Public verification.** Anyone holding a sample's QR code can open `/verify` and see its custody history, chain integrity and evidence hashes — with all personal data removed and no login needed.

## Roles

| Role | What they do |
|---|---|
| Collection officer | Registers, collects and seals samples, starts transfers, resolves incidents |
| Transport personnel | Sees the pickup queue and confirms pickup. Couriers cannot open sample pages or log readings |
| Lab reception officer | Receives handovers once the courier has picked them up, rescans the sample and seal, accepts or rejects them, verifies on arrival, resolves incidents |
| Lab technician | Processes and tests samples, publishes results, splits aliquots, archives, issues credentials |
| Independent verifier | Read-only access to samples, evidence, incidents and audit logs |
| Platform admin | Manages organisations, Sethu setup and everything above |

Access is enforced on the server in every API route, and users only see samples their organisation has handled.

## Demo accounts

All seeded accounts use the password `TracewellDemo#2026`.

| Email | Role | Organisation |
|---|---|---|
| `admin@tracewell.demo` | Platform admin | ADMIN-ORG |
| `collector@hospital-a.demo` | Collection officer | HOSP-A |
| `courier@transport.demo` | Transport personnel | TRANS-ORG |
| `reception@lab-b.demo` | Lab reception officer | LAB-B |
| `tech@lab-b.demo` | Lab technician | LAB-B |
| `verifier@audit.demo` | Independent verifier | AUDIT-VERIFIER |

## Suggested walkthrough

1. Sign in as the collector, press **Register sample** on the **Sample Registry** page, and open its Digital Evidence Twin. Move it to COLLECTED, then SEALED (a seal ID and seal photo are required).
2. Start a transfer to LAB-B from **Transfers → Send** (or **More actions → Send transfer** on the sample page).
3. Sign in as the courier and confirm pickup; then as lab reception, receive it. Try scanning the wrong sample code to see the mismatch rule block the handover and raise an incident.
4. Resolve the incident in the **Incident Centre** (a resolution note is required).
5. As lab reception, move the sample to VERIFIED. Then, as the lab technician, process and test it, split aliquots and view them in **Lineage**. TESTED needs a calibration record and a test report attached.
6. Open the sample QR link (`/verify?token=twq_...`) in a private window, or paste the `twq_` token into `/verify`, to see the public view.

`npm run demo:e2e` runs the same scenario end to end against a seeded database.

---

## About the Cystar Winter School Hackathon

The **Cystar Winter School Hackathon 2026** is a winter programme run by Cystar that pairs a taught school on decentralised identity and trust infrastructure with a timed build. Participants work through the **Sethu** stack — decentralised identifiers, an asset registry, and verifiable credentials — and then ship a working product on top of it.

The brief for this edition was to take a real-world trust problem and make it verifiable rather than merely recorded. Team C4E chose laboratory chain of custody, because it is a domain where the record *is* the evidence: if you cannot prove who held a sample and what happened to it, the test result is worth very little.

**What the hackathon asked for, and where it lives in this repository:**

| Requirement | Where it is |
|---|---|
| A working product, not a prototype | A full Next.js application with 143 automated tests |
| Real use of the Sethu trust layer | `web-app/src/lib/sethu/` — DIDs, assets, transfers, credentials, outbox |
| Verifiable credentials, not just stored claims | `/credentials` and the public `/verify` portal |
| A public verification path | `/verify` — no account, no private data |
| A mobile companion | `mobile-app/` — Expo / React Native, signed APK included |
| A pitch | `submission/TraceWell-C4E.pptx` and the demo recordings in `submission/` |

**Team C4E.** The submission artefacts — deck, demo videos, subtitles and the trust-triangle diagram — are in [`submission/`](submission/).

---

## Repository layout

```
web-app/            Next.js 15 application (the product)
  src/app/          pages and API routes
  src/lib/custody/  lifecycle rules, hash-chained events, handover protocol
  src/lib/errors/   the ten accidental-error rules
  src/lib/samples/  registration, QR tokens, digital evidence twin, lineage
  src/lib/sethu/    Sethu client, rate limiter, outbox, DIDs, assets, credentials
  src/lib/storage/  encrypted evidence storage (Vultr S3 or local)
  prisma/           schema and seed data
  tests/            Vitest suites
  deploy/           Caddy, nginx and VPS setup guides

mobile-app/         Expo / React Native companion app
  src/app/          screens (login, dashboard, scan, sample, verify)
  src/components/   brand mark, keyboard-aware layout, shared UI
  assets/           logo.gif and the generated icon set
  scripts/          build-android-icons.ps1 — regenerates every launcher icon
  android/          generated by `expo prebuild` (gitignored)

docs/screenshots/   the images used in this README
submission/         hackathon deliverables: deck, demo videos, subtitles
reference/          Cystar and Sethu reference material (credentials gitignored)
```

## Tech stack

**Web** — Next.js 15 (App Router), React 19, TypeScript, PostgreSQL (Neon) through Prisma, Vultr Object Storage (S3-compatible) for encrypted evidence, Sethu REST API behind a rate-limited client and a transactional outbox, `jose` signed session cookies, `bcryptjs`, Zod, React Flow for lineage graphs, `html5-qrcode` for camera scanning, Vitest, Docker and Caddy.

**Mobile** — Expo SDK with React Native, `expo-router`, `expo-camera` for QR scanning, `expo-secure-store` for the session token.

## Running locally

### Web app

Requires Node.js 20 or newer and a PostgreSQL database.

```bash
cd web-app
npm install
cp .env.example .env          # then fill in DATABASE_URL and DIRECT_URL
npx prisma generate
npx prisma db push            # create the schema
npm run prisma:seed           # organisations, sample types, demo accounts
npm run dev                   # http://localhost:3000
```

With `STORAGE_DRIVER="local"` evidence is stored encrypted on disk. Without a `SETHU_API_KEY` the app still runs; Sethu features report that the service is not configured.

### Mobile app

```bash
cd mobile-app
npm install
npx expo start                # scan the QR with Expo Go, or press `a` for Android
```

To rebuild the Android launcher icons and splash screen from `assets/logo.gif`:

```powershell
cd mobile-app
powershell -File scripts/build-android-icons.ps1
```

### Building the APK

A prebuilt arm64 APK is committed at [`mobile-app/TRACEWELL-1.0.0-arm64.apk`](mobile-app/TRACEWELL-1.0.0-arm64.apk) (41 MB). It covers every modern Android phone. To rebuild it:

```bash
cd mobile-app
npx expo prebuild --platform android --no-install
powershell -File scripts/build-android-icons.ps1   # icons + splash
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The APK lands at `android/app/build/outputs/apk/release/app-release.apk`.

> **Why arm64 only.** A universal build carries four ABIs and weighs 119 MB, of which 59 MB is `x86`/`x86_64` — emulator-only architectures no phone uses. Restricting to `arm64-v8a` cuts it to 41 MB with no loss on real devices. Add `armeabi-v7a` if you need pre-2017 hardware.

> **Windows build note.** Two things must be in place or the native build fails:
> 1. `android/build.gradle` sets `buildStagingDirectory "C:\\cxx\\${project.name}"` for every Android module. AGP forces `CMAKE_OBJECT_PATH_MAX=1024`, so CMake never shortens paths, and ninja's `mkdir` fails past 260 characters. Setting it only on `:app` is not enough — `react-native-worklets` builds its own native target.
> 2. Even with staging, object filenames embed the absolute source path, so a deep checkout still overflows. Build from a short path (e.g. `C:\twm`) if the repo lives under a long directory.
>
> `expo prebuild` regenerates `android/`, so re-apply both after any prebuild.

## Checks

```bash
cd web-app
npm run typecheck
npm run lint
npm test                      # 24 test files, 143 tests
npm run build
```

## Deployment

The production instance runs on a Vultr Ubuntu VM: Docker runs the Next.js standalone build on `127.0.0.1:3000` and Caddy terminates HTTPS. See [`web-app/deploy/COMPLETE_SETUP_GUIDE.md`](web-app/deploy/COMPLETE_SETUP_GUIDE.md) and [`web-app/deploy/VULTR_DEPLOY.md`](web-app/deploy/VULTR_DEPLOY.md).

```bash
cd web-app
docker compose -f docker-compose.prod.yml up -d --build
```

In production the app refuses to start unless `SESSION_SECRET`, `EVIDENCE_MASTER_KEY` and `CAPABILITY_SIGNING_SECRET` are set to non-default values.

## Current status

- All features above have been built and tested.
- **Sethu onboarding is complete.** Team DID, schema registration, issuer status, credential issuance and credential verification all passed against the Sethu API (`POST /v1/verify` returned `valid: true` with all eight checks passing). Asset registration and custody transfers on Sethu work from the app.
- **TraceWell's own credential schema is approved.** `tracewell-sample-lifecycle-v1` is `ACTIVE` on Sethu and issuer permissions are `APPROVED` for the five organisation DIDs. The organisation DIDs are owned by the sandbox team account and are flagged `isSandboxSimulated` wherever they are shown.
- Temperature readings in the demo are simulated and labelled as such in the UI.
- One test is currently failing: `tests/auth-surface.test.ts` asserts that the shared demo password appears nowhere in source, and `src/app/login/page.tsx` hardcodes it for the demo role buttons. This is a known, deliberate trade-off for the demo build.

## Security

`.env`, `web-app/.env`, `reference/Details.txt` and the production environment file contain live credentials (`SETHU_API_KEY`, Neon `DATABASE_URL` / `DIRECT_URL`, Vultr Object Storage keys, VPS access). They are gitignored. Never print, hardcode or commit them.
