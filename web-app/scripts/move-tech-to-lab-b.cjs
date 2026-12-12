// One-off, owner-approved data fix: move the demo technician tech@lab-b.demo
// from TEST-DEPT to LAB-B so the technician can work on samples received into
// Lab B. Writes the previous organisation to tech-org-revert.json first.
//
// Run from the project root:  node scripts/move-tech-to-lab-b.cjs
// Revert:                     node scripts/move-tech-to-lab-b.cjs --revert
const { PrismaClient } = require("@prisma/client");
const fs = require("fs");

const REVERT_FILE = "tech-org-revert.json";
const p = new PrismaClient();

(async () => {
  const u = await p.user.findUnique({
    where: { email: "tech@lab-b.demo" },
    include: { organisation: true },
  });
  if (!u) throw new Error("tech@lab-b.demo not found");

  if (process.argv.includes("--revert")) {
    const saved = JSON.parse(fs.readFileSync(REVERT_FILE, "utf8"));
    await p.user.update({ where: { id: u.id }, data: { organisationId: saved.oldOrgId } });
    console.log("reverted to", saved.oldOrgCode);
  } else {
    const lab = await p.organisation.findUnique({ where: { code: "LAB-B" } });
    if (!lab) throw new Error("LAB-B not found");
    console.log("before", u.organisation.code);
    if (u.organisation.code !== "LAB-B") {
      fs.writeFileSync(
        REVERT_FILE,
        JSON.stringify(
          { userId: u.id, oldOrgId: u.organisationId, oldOrgCode: u.organisation.code, at: new Date().toISOString() },
          null,
          2
        )
      );
      await p.user.update({ where: { id: u.id }, data: { organisationId: lab.id } });
    }
  }
  const a = await p.user.findUnique({ where: { email: "tech@lab-b.demo" }, include: { organisation: true } });
  console.log("now", a.organisation.code);
  await p.$disconnect();
})().catch(async (e) => {
  console.error(e.message);
  await p.$disconnect();
  process.exit(1);
});
