#!/bin/bash
# Verifies the issued credential against Sethu POST /v1/verify.
set -e
cd /opt/tracewell
set -a
. ./.env.production
set +a

docker run --rm -v /tmp:/tmp \
  -e SETHU_BASE="$SETHU_API_BASE_URL" \
  node:22-alpine node -e '
const fs = require("fs");
const jwt = fs.readFileSync("/tmp/cred.jwt", "utf8").trim();
const base = process.env.SETHU_BASE;

(async () => {
  const res = await fetch(base + "/v1/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ credential: jwt }),
  });
  const text = await res.text();
  console.log("HTTP", res.status);
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = null; }
  if (parsed) {
    console.log("VALID", parsed.valid);
    console.log("CHECKS", JSON.stringify(parsed.checks ?? null));
    console.log("REVEALED", JSON.stringify(parsed.revealed_claims ?? null));
    console.log("ERROR", parsed.error ? JSON.stringify(parsed.error) : "none");
  } else {
    console.log("RAW", text.slice(0, 400));
  }
})();
'
