# TRACEWELL Deployment Runbook (Vultr Cloud Compute + Vultr Object Storage + Neon PostgreSQL)

## 1. Provision Neon PostgreSQL (Co-located Region)
1. Create a Neon project in the same region as your Vultr instance (e.g., `ap-southeast-1` Singapore for Vultr `sgp1`, or `us-east-1` for Vultr `ewr1`).
2. Copy both connection strings from the Neon **Connect** panel:
   - `DATABASE_URL` (`-pooler` hostname, transaction pooler for runtime Prisma Client)
   - `DIRECT_URL` (direct unpooled hostname for `prisma migrate deploy`)

## 2. Provision Vultr Object Storage (Private S3 Bucket)
1. In the Vultr Customer Portal, create an **Object Storage** subscription in the same region (e.g., `sgp1.vultrobjects.com`).
2. Create a **private** bucket (e.g., `tracewell-evidence-private`) with no public read access.
3. Record `VULTR_S3_ENDPOINT`, `VULTR_S3_REGION`, `VULTR_S3_BUCKET`, `VULTR_S3_ACCESS_KEY`, and `VULTR_S3_SECRET_KEY`.

## 3. Provision Vultr Cloud Compute & Network Firewall
1. Deploy an **Ubuntu 24.04 LTS** High Frequency Cloud Compute instance (Recommended: 3–4 vCPU, 8–16 GB RAM, 128–256 GB NVMe).
2. Attach a **Vultr Network Firewall** group allowing inbound TCP `22` (SSH), `80` (HTTP/ACME), and `443` (HTTPS) only. Keep port `3000` closed publicly.
3. Install Docker + Compose plugin (`docker-ce`, `docker-compose-plugin`), Nginx, and Certbot:
   ```bash
   sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx
   ```

## 4. Configure Environment & Run Migrations
1. Copy `.env.example` to `.env.production` on the VPS and set:
   - `DATABASE_URL`, `DIRECT_URL` (Neon)
   - `SETHU_API_KEY` (server-side only)
   - `STORAGE_DRIVER=vultr` and Vultr S3 credentials
   - Strong random 64-hex `EVIDENCE_MASTER_KEY`, `SESSION_SECRET`, `CAPABILITY_SIGNING_SECRET`
   - `NEXT_PUBLIC_APP_URL=https://tracewell.yourdomain.com`
2. Run Prisma migrations against Neon (`DIRECT_URL`) and seed initial organisations/sample types:
   ```bash
   set -a && source .env.production && set +a
   npx prisma migrate deploy
   npx tsx prisma/seed.ts
   ```

## 5. Start Container & Enable TLS
```bash
docker compose -f docker-compose.prod.yml up -d --build
sudo cp deploy/nginx-tracewell.conf /etc/nginx/sites-available/tracewell
sudo ln -sf /etc/nginx/sites-available/tracewell /etc/nginx/sites-enabled/tracewell
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d tracewell.yourdomain.com
```
