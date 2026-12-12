#!/bin/bash
# Completes the Sethu "Verify a credential" step against the live API.
set -e
cd /opt/tracewell
set -a
. ./.env.production
set +a

echo "BASE=$SETHU_API_BASE_URL"

curl -s -H "Authorization: Bearer $SETHU_API_KEY" \
  "$SETHU_API_BASE_URL/v1/credentials?role=issued" -o /tmp/creds.json

echo "BYTES=$(wc -c < /tmp/creds.json)"

docker run --rm -v /tmp:/tmp node:22-alpine node -e '
const fs = require("fs");
const j = JSON.parse(fs.readFileSync("/tmp/creds.json", "utf8"));
const list = j.credentials || [];
console.log("ISSUED_COUNT", list.length);
if (!list.length) process.exit(0);
const c = list[0];
const payload = JSON.parse(Buffer.from(c.credential.split(".")[1], "base64url").toString());
console.log("CRED_ID", payload.id);
console.log("ISSUER", payload.issuer);
console.log("HOLDER", payload.credentialSubject && payload.credentialSubject.id);
console.log("SCHEMA", payload.credentialSchema && payload.credentialSchema.id);
console.log("VALID_UNTIL", payload.validUntil);
fs.writeFileSync("/tmp/cred.jwt", c.credential);
'
