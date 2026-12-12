# TRACEWELL — Complete Click-by-Click Setup Guide (Neon + Vultr + Sethu)

This guide walks you through **every single click and command** required to provision **Neon PostgreSQL**, **Vultr Object Storage**, **Vultr Network Firewall**, **Vultr Cloud Compute**, **Sethu integration**, and **HTTPS**, plus how to run locally on Windows for development.

> **Security Reminder:** Never paste your real `SETHU_API_KEY`, Neon passwords, or Vultr S3 Secret Key into Git or frontend code. They only belong inside `.env` / `.env.production` (which are gitignored).

---

## Part 1 — Neon PostgreSQL Setup (Click-by-Click)

1. Go to [https://console.neon.tech/](https://console.neon.tech/) and sign in (or create a free/pro account).
2. Click **Create a project** (or **New Project**).
3. Fill in the project details:
   - **Project name:** `tracewell`
   - **Postgres version:** `16` (or `17`)
   - **Cloud provider / Region:** Pick the region **closest to your planned Vultr datacenter**:
     - If deploying Vultr in **Singapore (`sgp1`)** → choose **AWS Asia Pacific (Singapore) `ap-southeast-1`**.
     - If deploying Vultr in **New Jersey (`ewr1`)** → choose **AWS US East (N. Virginia) `us-east-1`** or **Ohio `us-east-2`**.
     - If deploying Vultr in **Amsterdam (`ams1`)** → choose **AWS Europe (Frankfurt) `eu-central-1`**.
4. Click **Create project**.
5. On your Neon project dashboard, click the **Connect** button (top-right or left sidebar) to open the **Connect to your branch** modal.
6. Verify **Branch** is `main` (or `production`), **Database** is `neondb` (or create one named `tracewell`), and **Role** is your default owner role.
7. **Copy the Pooled Connection String (`DATABASE_URL`):**
   - Ensure the **Connection pooling** toggle switch is **ON** (hostname contains `-pooler`).
   - Copy the `postgresql://...` string. Example shape:
     `postgresql://neondb_owner:PASSWORD@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
   - Save this somewhere temporary as **`DATABASE_URL`**.
8. **Copy the Direct Connection String (`DIRECT_URL`):**
   - Switch the **Connection pooling** toggle **OFF** (hostname does **not** have `-pooler`).
   - Copy the `postgresql://...` string. Example shape:
     `postgresql://neondb_owner:PASSWORD@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
   - Save this somewhere temporary as **`DIRECT_URL`**.

---

## Part 2 — Vultr Object Storage Setup (Private Evidence Bucket)

1. Log in to the [Vultr Customer Portal](https://my.vultr.com/).
2. In the left navigation menu, expand **Products** → click **Object Storage**.
3. Click **+ Add Object Storage** (or **Deploy**).
4. Select the **same Datacenter Region** you chose for Neon (e.g., **Singapore (`sgp1`)** or **New Jersey (`ewr1`)**).
5. Enter a label (e.g., `tracewell-storage`) and click **Add**.
6. Wait ~30 seconds until status shows **Active**, then click your new Object Storage subscription to open its overview page.
7. Under **S3 Credentials**, copy and save:
   - **Hostname** (e.g., `sgp1.vultrobjects.com`) → your `VULTR_S3_ENDPOINT` is `https://sgp1.vultrobjects.com` and `VULTR_S3_REGION` is `sgp1`.
   - **Access Key** → **`VULTR_S3_ACCESS_KEY`**
   - **Secret Key** (click eye/reveal icon to copy) → **`VULTR_S3_SECRET_KEY`**
8. Click the **Buckets** tab at the top of the Object Storage page.
9. Click **Create Bucket**.
10. Enter a globally unique lowercase bucket name (e.g., `tracewell-evidence-private-01`) and click **Create Bucket**.
11. **Do NOT make the bucket public.** TRACEWELL encrypts every file with AES-256-GCM before upload and serves downloads only via RBAC / short-lived signed backend links.

---

## Part 3 — Vultr Network Firewall Setup (Click-by-Click)

1. In the Vultr Portal left sidebar, expand **Products** → **Network** → click **Firewall**.
2. Click **Create Firewall Group**.
3. Enter **Name:** `tracewell-web-fw` and click **Add Firewall Group**.
4. Click `tracewell-web-fw` to open its rules page.
5. Under **Inbound IPv4 Rules**, add these **3 rules** (click **Add Rule** after each):
   - **Rule 1 (SSH):** Protocol `TCP`, Port `22`, Source `Anywhere (0.0.0.0/0)` *(or restrict to your own public IP for tighter security)*.
   - **Rule 2 (HTTP):** Protocol `TCP`, Port `80`, Source `Anywhere (0.0.0.0/0)` *(needed for Let's Encrypt SSL challenge & HTTP→HTTPS redirect)*.
   - **Rule 3 (HTTPS):** Protocol `TCP`, Port `443`, Source `Anywhere (0.0.0.0/0)`.
6. **Do NOT open port `3000` or `5432`.** Next.js listens only on `127.0.0.1:3000` behind Nginx.

---

## Part 4 — Vultr Cloud Compute VPS Deployment (Click-by-Click)

1. In the Vultr Portal left sidebar, click **Products** → **Compute** → click the blue **`+` (Deploy Server)** button.
2. **Choose Type:** Select **Cloud Compute** (recommended: **High Frequency** for fast `docker build` and single-thread Node.js performance).
3. **Choose Location:** Select the **exact same region** as Neon & Object Storage (e.g., **Singapore**).
4. **Choose Image:** Select **Operating System** → **Ubuntu** → **24.04 LTS x64**.
5. **Choose Size:**
   - **Recommended:** **3 vCPU / 8 GB RAM / 256 GB NVMe** or **4 vCPU / 16 GB RAM / 384 GB NVMe**.
   - **Minimum:** 2 vCPU / 4 GB RAM (avoid <4 GB RAM so `next build` doesn't run out of memory).
6. **Additional Features:**
   - Enable **IPv6** (optional).
   - Under **Firewall Group**, select **`tracewell-web-fw`**.
   - Under **SSH Keys**, select or paste your SSH public key (recommended), or use the auto-generated root password.
7. **Server Hostname & Label:** `tracewell-prod`.
8. Click **Deploy Now**.
9. Wait 1–2 minutes until the instance status becomes **Running**, then click `tracewell-prod` and copy its **IP Address** (`<VPS_IP>`).

---

## Part 5 — DNS Setup for HTTPS

Choose **one** of these options:
- **Option A (Custom Domain):** In your DNS provider (Cloudflare/Namecheap/GoDaddy), create an **A record** pointing `tracewell.yourdomain.com` → `<VPS_IP>`.
- **Option B (No Domain / Hackathon Quick HTTPS):** Use `sslip.io` automatically—replace dots in `<VPS_IP>` with dashes, e.g. if your IP is `139.180.150.20`, your HTTPS hostname is `tracewell.139-180-150-20.sslip.io` (zero DNS setup required, and Let's Encrypt issues real TLS certificates for `sslip.io` hostnames!).

---

## Part 6 — Provision Software, Code & Secrets on the Vultr VPS

SSH into your server from your local terminal:
```bash
ssh root@<VPS_IP>
```

### 6.1 Install Docker, Docker Compose, Node.js 22, Nginx & Certbot
Run these commands on the VPS:
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y ca-certificates curl gnupg git nginx certbot python3-certbot-nginx

# Install Docker & Compose plugin
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# Install Node.js 22 (for running Prisma push, seed, and demo CLI directly against Neon)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

### 6.2 Copy TRACEWELL Code to `/opt/tracewell`
From your **Windows laptop** (in the project root folder `C:\Users\gargp\Downloads\Cystar WInter School Hackathon`), upload the project (excluding `node_modules` and `.next`) via `scp` or `git`:
```powershell
# On your Windows laptop (PowerShell):
tar --exclude=node_modules --exclude=.next --exclude=local-vault -czf tracewell.tar.gz .
scp tracewell.tar.gz root@<VPS_IP>:/root/
```
Then **on the Vultr VPS**:
```bash
sudo mkdir -p /opt/tracewell
sudo tar -xzf /root/tracewell.tar.gz -C /opt/tracewell
cd /opt/tracewell
```

### 6.3 Generate Random App Secrets & Create `.env.production`
On the VPS inside `/opt/tracewell`, generate three strong secrets:
```bash
openssl rand -hex 32   # copy output -> SESSION_SECRET
openssl rand -hex 32   # copy output -> EVIDENCE_MASTER_KEY (must be 64 hex chars)
openssl rand -hex 32   # copy output -> CAPABILITY_SIGNING_SECRET
```

Create `/opt/tracewell/.env.production` (and symlink `.env` to it for Prisma CLI):
```bash
cat > /opt/tracewell/.env.production <<'EOF'
DATABASE_URL="PASTE_NEON_POOLED_URL_HERE"
DIRECT_URL="PASTE_NEON_DIRECT_URL_HERE"

SETHU_API_BASE_URL="https://api.13-126-76-180.sslip.io"
SETHU_PUBLIC_NODE_URL="https://node.13-126-76-180.sslip.io"
SETHU_API_KEY="PASTE_YOUR_SETHU_API_KEY_HERE"

STORAGE_DRIVER="vultr"
VULTR_S3_ENDPOINT="https://sgp1.vultrobjects.com"
VULTR_S3_REGION="sgp1"
VULTR_S3_BUCKET="YOUR_VULTR_BUCKET_NAME"
VULTR_S3_ACCESS_KEY="YOUR_VULTR_ACCESS_KEY"
VULTR_S3_SECRET_KEY="YOUR_VULTR_SECRET_KEY"

SESSION_SECRET="PASTE_RANDOM_HEX_1"
EVIDENCE_MASTER_KEY="PASTE_RANDOM_HEX_2"
CAPABILITY_SIGNING_SECRET="PASTE_RANDOM_HEX_3"

NEXT_PUBLIC_APP_URL="https://YOUR_DOMAIN_OR_SSLIP_HOSTNAME"
EOF

chmod 600 /opt/tracewell/.env.production
ln -sf /opt/tracewell/.env.production /opt/tracewell/.env
```
*(Update `VULTR_S3_ENDPOINT` and `VULTR_S3_REGION` if you picked a region other than `sgp1`.)*

---

## Part 7 — Push Schema to Neon, Seed Demo Data & Check Sethu

On the VPS inside `/opt/tracewell`:
```bash
set -a && source .env.production && set +a
npm ci
npx prisma generate
npx prisma db push
npx tsx prisma/seed.ts
```

Expected output from `seed.ts`:
`TRACEWELL seed complete: 8 organisations, 12 sample types, 6 demo users.`

Optional: run the full Section 14 reproducible end-to-end demo via CLI to verify Neon + Vultr S3 + Sethu together:
```bash
npx tsx scripts/demo-e2e.ts
```

---

## Part 8 — Build Docker Container, Configure Nginx & Enable HTTPS

On the VPS inside `/opt/tracewell`:

1. **Build and start the Next.js production container** (bound safely to `127.0.0.1:3000`):
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   docker compose -f docker-compose.prod.yml logs -f --tail=50
   ```
   Confirm you see Next.js listening on port `3000`, then press `Ctrl+C`.

2. **Configure Nginx reverse proxy:**
   Edit `deploy/nginx-tracewell.conf` and replace `tracewell.yourdomain.com` with your actual domain or `sslip.io` hostname:
   ```bash
   sed -i 's/tracewell.yourdomain.com/YOUR_DOMAIN_OR_SSLIP_HOSTNAME/g' deploy/nginx-tracewell.conf
   sudo cp deploy/nginx-tracewell.conf /etc/nginx/sites-available/tracewell
   sudo ln -sf /etc/nginx/sites-available/tracewell /etc/nginx/sites-enabled/tracewell
   sudo rm -f /etc/nginx/sites-enabled/default
   sudo nginx -t && sudo systemctl reload nginx
   ```

3. **Issue free Let's Encrypt TLS certificate:**
   ```bash
   sudo certbot --nginx -d YOUR_DOMAIN_OR_SSLIP_HOSTNAME
   ```
   Follow the prompts (enter email, agree to TOS). Certbot automatically updates Nginx for HTTPS and schedules auto-renewal.

---

## Part 9 — Running Locally on Your Windows Laptop (Optional Dev Mode)

If you also want to run TRACEWELL locally on Windows against your Neon DB & Sethu:
1. Copy `.env.example` to `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Edit `.env` and fill in `DATABASE_URL`, `DIRECT_URL` (from Neon), `SETHU_API_KEY` (from `reference/Details.txt` / Sethu Console), and either:
   - `STORAGE_DRIVER="local"` (uses encrypted local disk folder `local-vault/`), **or**
   - `STORAGE_DRIVER="vultr"` with your Vultr S3 credentials.
3. Push schema, seed, and start dev server:
   ```powershell
   npx prisma generate
   npx prisma db push
   npx tsx prisma/seed.ts
   npm run dev
   ```
4. Open `http://localhost:3000`.

---

## Part 10 — Post-Setup Walkthrough & Sethu Organiser Approvals

1. Open `https://YOUR_DOMAIN_OR_SSLIP_HOSTNAME/login` (or `http://localhost:3000/login`).
2. **Demo Accounts** (password for all seeded accounts: `TracewellDemo#2026`):
   - `admin@tracewell.demo` — `PLATFORM_ADMIN` (`ADMIN-ORG`)
   - `collector@hospital-a.demo` — `COLLECTION_OFFICER` (`HOSP-A`)
   - `courier@transport.demo` — `TRANSPORT_PERSONNEL` (`TRANS-ORG`)
   - `reception@lab-b.demo` — `LAB_RECEPTION_OFFICER` (`LAB-B`)
   - `tech@lab-b.demo` — `LAB_TECHNICIAN` (`TEST-DEPT`)
   - `verifier@audit.demo` — `INDEPENDENT_VERIFIER` (`AUDIT-VERIFIER`)
3. **Bootstrap Sethu DIDs & Schema:**
   - Sign in as `admin@tracewell.demo` → open **Sethu Credentials** (`/credentials`).
   - Click **Bootstrap / Sync Sethu DIDs & Schemas**.
   - This provisions/maps Organisation DIDs and registers schema `tracewell-sample-lifecycle-v1` + issuer requests on Sethu.
   - **Important Hackathon Note:** Ask a Sethu organiser to approve `tracewell-sample-lifecycle-v1` and your issuer DIDs in the Sethu Operator Console. Until approved, TRACEWELL honestly displays `PENDING` / `REQUESTED` statuses while asset provenance (`/v1/assets`) and custody workflows continue working normally.
4. **Verify End-to-End Flow:**
   - Sign in as `collector@hospital-a.demo` → **Register Sample** (`TW-001` & `TW-002`) → open `TW-001` Digital Twin → advance `COLLECTED` → upload `SEAL_EVIDENCE` → advance `SEALED` → click **Register Sample as Sethu Asset** → **Initiate Transfer** to `LAB-B`.
   - Sign in as `courier@transport.demo` → **Receive Handover** → click **Transport Pickup (In Transit)**.
   - Sign in as `reception@lab-b.demo` → **Receive Handover** → type `TW-002` and click **Accept Custody** → observe Error 1 (`SAMPLE_ID_MISMATCH`) blocking acceptance and creating an incident → type `TW-001` and click **Accept Custody** → custody transfers + Sethu asset transfer queues.
   - Sign in as `tech@lab-b.demo` → **Lineage Explorer** to split aliquots → **Testing & Results** to record results → **Sethu Credentials** to issue & revoke/suspend credentials.
   - Open `/verify` (no login required) → lookup `TW-001` → verify live against Sethu, then revoke and re-verify to see the live revocation failure alongside preserved historical verification reports.
