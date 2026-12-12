# TraceWell: presentation script

One short script per slide of `TraceWell-C4E.pptx` (14 slides). Each one takes about 25 to 35 seconds to say, so the whole talk runs about 7 minutes.

---

### 1. TraceWell
Hello, we're Team C4E, and this is TraceWell: a tamper-evident chain of custody for lab samples, from the moment a sample is collected to the moment its result is published. The blocks on the right show the whole idea in one picture: every custody event carries the hash of the event before it, so the history can't be quietly rewritten.

### 2. The problem
A test result is only as good as the custody record behind it. A sample changes hands several times before it's tested, and each handover is usually recorded on paper or inside one lab's own system. That is where things go wrong: a swapped label, a broken seal, a box left in the heat, a skipped check. Any one of these can invalidate a result, and nobody outside can check what happened.

### 3. Our answer
TraceWell does three things. It **enforces** the process: 11 lifecycle stages and 10 error rules run on the server, so a wrong step is refused, not just logged. It **records** every event in an append-only, hash-chained log with encrypted evidence. And it **proves** the history to anyone, through Sethu credentials and a public verification page.

### 4. How it works
One sample, six roles, one record. The collection officer registers, collects and seals the sample. The courier scans it at pickup. Lab reception rescans the sample and the seal on arrival; a mismatch is blocked. The lab technician processes and tests it. Then anyone can verify the record. Underneath, all eleven stages are enforced on the server, in order.

### 5. Tamper evidence
Every custody event stores the SHA-256 hash of the one before it. If someone edits a past event, here number 43, its hash stops matching and every link after it breaks. The public page re-checks the whole chain live. Mistakes are fixed by adding a correction event, never by rewriting history, and evidence files fail their digest check if they're changed.

### 6. Error prevention
These are the ten mistakes TraceWell won't let you make: a mismatched sample ID, a duplicate registration, a missing acknowledgement, a broken seal, a skipped stage, unsuitable storage, an unauthorised organisation, missing evidence, a double submission, and an inconsistent aliquot family. Each block writes an incident that says what went wrong, why it was blocked, and how to fix it.

### 7. Sethu integration
The proof doesn't depend on us; it's anchored on Sethu. Every hospital, courier and lab holds a decentralised identifier, every sample is a Sethu asset, handovers are mirrored through a rate-limited outbox, and milestones are issued as verifiable credentials. Verification checks the signature, the issuer, the schema, validity and revocation, with a fresh one-time nonce. No personal data ever goes on chain.

### 8. Public verification
Anyone with the label can check the record, with no account needed. Scan the QR, upload a photo, or paste the token. You see every stage in order, a live check of the chain, the fingerprint of every evidence file, and the Sethu status. You never see private sample data or operator identities, and because only the label's random token works, nobody can guess their way through sample codes.

### 9. Who can do what
Access is checked on the server for every request, and every stage belongs to one role. The collector registers, collects, seals and sends. The courier confirms pickup. Lab reception receives the sample, rechecks it and verifies it on arrival. The technician processes it, tests it, publishes the result and archives it. Each person sees only the tasks they can act on now, plus a read-only history of their own organisation's work. New staff sign up with their service ID, and their own organisation approves them.

> Note: slide 9's role card still says the lab technician "Verifies, tests, splits aliquots". The app now gives verification on arrival to lab reception. Say it as written in this script, or change the slide if you want the two to match.

### 10. Architecture
One server, three stores of truth. The browser or phone talks to a Next.js 15 server, which checks roles on every request and runs the custody engine, the ten rules and the Sethu outbox. Records and the hash chain live in Neon Postgres, encrypted evidence lives in Vultr Object Storage, and the independent proofs live on Sethu. It runs in Docker on a Vultr VM, behind Caddy for HTTPS, with 143 automated tests.

### 11. The product
This is TraceWell, live today. The home page explains the custody model with an interactive rack you can explore. Signing in is quick, with demo roles one tap away, and it works in light and dark themes. Errors are written in plain language, and you can scan a QR with the camera, from a photo, or from a PDF.

### 12. The operator console
Every role sees the same record from its own side. The dashboard shows live figures and custody activity. The sample registry lists every sample, its stage and who holds it. The Digital Evidence Twin shows the full custody history of a single sample, and the incident centre shows what was blocked, why, and how to resolve it.

### 13. Evidence and credentials
Files, handovers and proofs are all in one place. Evidence is encrypted with AES-256-GCM at rest and its SHA-256 digest is checked on download, so a changed file is refused. Every handover needs both parties to scan, so nothing moves on one signature, and Sethu credentials are issued, verified and revoked against a fresh nonce.

### 14. Close
TraceWell: every handover recorded, every result provable. The live site and the public verification page at /verify are open right now, and the demo accounts are in the README. Thank you from Team C4E. We're happy to take questions.
