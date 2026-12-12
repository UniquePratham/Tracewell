// Runs a shell command on the TRACEWELL VPS over SSH.
// Usage: node scripts/vps-run.cjs "<command>"
// The password is read from TRACEWELL_VPS_PASSWORD so it never lands in a file.
const { Client } = require("ssh2");

const host = process.env.TRACEWELL_VPS_HOST || "YOUR_SERVER_IP";
const username = process.env.TRACEWELL_VPS_USER || "root";
const password = process.env.TRACEWELL_VPS_PASSWORD;
const command = process.argv[2];

if (!password) {
  console.error("TRACEWELL_VPS_PASSWORD is not set");
  process.exit(2);
}
if (!command) {
  console.error('usage: node scripts/vps-run.cjs "<command>"');
  process.exit(2);
}

const conn = new Client();
let exitCode = 0;

conn
  .on("ready", () => {
    conn.exec(command, (err, stream) => {
      if (err) {
        console.error(err.message);
        conn.end();
        process.exit(1);
      }
      stream
        .on("close", (code) => {
          exitCode = code ?? 0;
          conn.end();
        })
        .on("data", (d) => process.stdout.write(d))
        .stderr.on("data", (d) => process.stderr.write(d));
    });
  })
  .on("error", (err) => {
    console.error("SSH error:", err.message);
    process.exit(1);
  })
  .on("close", () => process.exit(exitCode))
  .connect({ host, port: 22, username, password, readyTimeout: 30000 });
