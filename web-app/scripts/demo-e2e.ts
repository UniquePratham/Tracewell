import { prisma } from "@/lib/db";
import { getStorageProvider } from "@/lib/storage";
import { advanceSampleStage, getDigitalTwin, registerSample } from "@/lib/samples/service";
import { acknowledgeCustodyTransfer, initiateCustodyTransfer } from "@/lib/custody/handover";
import { splitSampleIntoAliquots } from "@/lib/samples/lineage";
import { ensureOrganisationDids } from "@/lib/sethu/identity";
import { ensureIssuerPermission, syncSchemaRegistry, TRACEWELL_LIFECYCLE_SCHEMA_ID } from "@/lib/sethu/schemas";
import { fetchSethuAssetLive, registerSampleAsSethuAsset } from "@/lib/sethu/assets";
import {
  issueMilestoneCredential,
  updateCredentialLifecycleStatus,
  verifyCredentialWithFreshNonce,
} from "@/lib/sethu/credentials";

async function runDemo() {
  console.log("=== TRACEWELL END-TO-END DEMONSTRATION (Section 14) ===");

  const collector = await prisma.user.findUniqueOrThrow({
    where: { email: "collector@hospital-a.demo" },
  });
  const courier = await prisma.user.findUniqueOrThrow({
    where: { email: "courier@transport.demo" },
  });
  const labReception = await prisma.user.findUniqueOrThrow({
    where: { email: "reception@lab-b.demo" },
  });
  const labTech = await prisma.user.findUniqueOrThrow({
    where: { email: "tech@lab-b.demo" },
  });
  const labB = await prisma.organisation.findUniqueOrThrow({
    where: { code: "LAB-B" },
  });

  // Step 1: Register TW-001 & TW-002
  const suffix = Date.now().toString(36).slice(-4).toUpperCase();
  const code1 = `TW-001-${suffix}`;
  const code2 = `TW-002-${suffix}`;
  const seal1 = `SEAL-${code1}`;

  const reg1 = await registerSample({
    sampleCode: code1,
    sampleTypeCode: "HC-BLOOD",
    collectionOrgId: collector.organisationId,
    collectorUserId: collector.id,
    collectionLocation: "Hospital A — Phlebotomy Bay 1",
    externalReference: `DEMO-${code1}`,
  });
  const reg2 = await registerSample({
    sampleCode: code2,
    sampleTypeCode: "HC-BLOOD",
    collectionOrgId: collector.organisationId,
    collectorUserId: collector.id,
    collectionLocation: "Hospital A — Phlebotomy Bay 2",
    externalReference: `DEMO-${code2}`,
  });
  if (!reg1.ok || !reg2.ok) {
    throw new Error("Sample registration failed during demo");
  }
  console.log(`1. Registered ${code1} and ${code2} with opaque QR tokens.`);

  // Step 2 & 3: Record collection + upload seal evidence + seal TW-001
  await advanceSampleStage({
    sampleId: reg1.sample.id,
    targetStage: "COLLECTED",
    actorUserId: collector.id,
    actorOrgId: collector.organisationId,
  });

  const sealDoc = Buffer.from(`Seal verification photo stub for ${seal1}`, "utf8");
  const storedSeal = await getStorageProvider().putEncrypted(
    `demo/${reg1.sample.id}/seal.txt`,
    sealDoc,
    "text/plain"
  );
  await prisma.evidence.create({
    data: {
      sampleId: reg1.sample.id,
      uploadedByUserId: collector.id,
      organisationId: collector.organisationId,
      evidenceType: "SEAL_EVIDENCE",
      title: `Seal Evidence ${seal1}`,
      mimeType: "text/plain",
      byteSize: storedSeal.byteSize,
      sha256: storedSeal.plaintextSha256,
      sethuMediaHash: storedSeal.sethuMediaHash,
      storageDriver: storedSeal.driver,
      storageKey: storedSeal.storageKey,
      encryptionIv: storedSeal.ivHex,
      encryptionTag: storedSeal.tagHex,
      lifecycleStage: "SEALED",
    },
  });

  await advanceSampleStage({
    sampleId: reg1.sample.id,
    targetStage: "SEALED",
    actorUserId: collector.id,
    actorOrgId: collector.organisationId,
    sealId: seal1,
  });
  console.log(`2-3. Collected, encrypted seal evidence, and sealed ${code1}.`);

  // Step 4: Bootstrap Sethu DIDs/schemas & register TW-001 as Sethu asset
  try {
    const dids = await ensureOrganisationDids();
    const hospDid = dids.find((d) => d.orgCode === "HOSP-A")?.did ?? null;
    await syncSchemaRegistry(hospDid);
    if (hospDid) {
      await ensureIssuerPermission(
        hospDid,
        TRACEWELL_LIFECYCLE_SCHEMA_ID,
        collector.organisationId
      ).catch(() => null);
    }
    const assetRes = await registerSampleAsSethuAsset({
      sampleId: reg1.sample.id,
      actorUserId: collector.id,
      actorOrgId: collector.organisationId,
      syncNow: true,
    });
    console.log("4. Sethu Asset registration:", assetRes.ok ? assetRes.asset.syncStatus : assetRes.error);
  } catch (err) {
    console.log("4. Sethu bootstrap/asset queued or offline:", err instanceof Error ? err.message : err);
  }

  // Step 5-6: Initiate transfer Hospital A -> Lab B, Transport ack pickup
  const trfRes = await initiateCustodyTransfer({
    sampleId: reg1.sample.id,
    initiatedByUserId: collector.id,
    fromOrgId: collector.organisationId,
    toOrgId: labB.id,
    notes: "Demo cold-chain dispatch",
  });
  if (!trfRes.ok) throw new Error(trfRes.error);
  console.log(`5. Transfer initiated: ${trfRes.transfer.transferRef} (PENDING).`);

  const pickup = await acknowledgeCustodyTransfer({
    transferId: trfRes.transfer.id,
    actorUserId: courier.id,
    actorOrgId: courier.organisationId,
    partyRole: "TRANSPORT",
    decision: "CARRIER_PICKUP",
    scannedSampleCode: code1,
    sealIntact: true,
  });
  console.log(`6. Transport pickup acknowledged: ${pickup.ok ? "IN_TRANSIT" : pickup.error}`);

  // Step 7-10: Deliberately scan TW-002 instead of TW-001 -> BLOCKED + Incident logged
  const mismatch = await acknowledgeCustodyTransfer({
    transferId: trfRes.transfer.id,
    actorUserId: labReception.id,
    actorOrgId: labReception.organisationId,
    partyRole: "RECEIVER",
    decision: "ACCEPTED",
    scannedSampleCode: code2,
    scannedSealId: seal1,
    sealIntact: true,
  });
  console.log(`7-10. Deliberate mismatch scan (${code2} vs ${code1}): blocked=${!mismatch.ok}`);

  // Step 11-13: Resolve mismatch incident after rescanning TW-001, then accept receipt
  if (!mismatch.ok && "incident" in mismatch && mismatch.incident) {
    await prisma.errorIncident.update({
      where: { id: mismatch.incident.id },
      data: {
        resolutionStatus: "RESOLVED",
        resolutionNotes: `Verified physical tube ${code1}; rejected mistaken scan of ${code2}`,
        resolvedByUserId: labReception.id,
        resolvedAt: new Date(),
      },
    });
  }
  const accept = await acknowledgeCustodyTransfer({
    transferId: trfRes.transfer.id,
    actorUserId: labReception.id,
    actorOrgId: labReception.organisationId,
    partyRole: "RECEIVER",
    decision: "ACCEPTED",
    scannedSampleCode: code1,
    scannedSealId: seal1,
    sealIntact: true,
  });
  console.log(`11-13. Correct scan accepted: ${accept.ok}`);

  // Step 14: Lab processing, aliquot split, and testing
  await advanceSampleStage({
    sampleId: reg1.sample.id,
    targetStage: "VERIFIED",
    actorUserId: labReception.id,
    actorOrgId: labReception.organisationId,
  });
  await advanceSampleStage({
    sampleId: reg1.sample.id,
    targetStage: "PROCESSING",
    actorUserId: labTech.id,
    actorOrgId: labTech.organisationId,
  });
  const split = await splitSampleIntoAliquots({
    parentSampleId: reg1.sample.id,
    actorUserId: labTech.id,
    actorOrgId: labTech.organisationId,
    aliquots: [
      { aliquotLabel: "Aliquot A: CBC", purpose: "CBC" },
      { aliquotLabel: "Aliquot B: Biochemistry", purpose: "Biochemistry" },
      { aliquotLabel: "Aliquot C: DNA", purpose: "DNA Analysis" },
    ],
  });
  console.log(`14. Created ${split.ok ? split.children.length : 0} child aliquots.`);

  // Step 15-18: Issue VC, Verify, Revoke, Re-Verify (honest Sethu status)
  const twin = await getDigitalTwin(reg1.sample.id, "PUBLIC");
  if (twin?.scope === "PUBLIC" && twin.trust.sethuAsset?.sethuAssetId) {
    const liveAsset = await fetchSethuAssetLive(twin.trust.sethuAsset.sethuAssetId);
    console.log("16-17. Live Sethu asset proof check:", liveAsset.available ? "AVAILABLE" : liveAsset.error);
  }

  const credAttempt = await issueMilestoneCredential({
    sampleId: reg1.sample.id,
    milestoneType: "TEST_COMPLETION",
    actorUserId: labTech.id,
    issuerOrgId: labTech.organisationId,
    syncNow: true,
  });
  if (credAttempt.ok && credAttempt.credential.sethuCredentialId) {
    const v1 = await verifyCredentialWithFreshNonce({
      credentialId: credAttempt.credential.id,
      audience: "tracewell.public.verifier",
    });
    console.log("17. Verification before revocation:", v1.ok ? v1.report.valid : v1.error);
    await updateCredentialLifecycleStatus({
      credentialId: credAttempt.credential.id,
      action: "REVOKE",
      actorUserId: labTech.id,
    });
    const v2 = await verifyCredentialWithFreshNonce({
      credentialId: credAttempt.credential.id,
      audience: "tracewell.public.verifier",
    });
    console.log("18. Verification after revocation:", v2.ok ? v2.report.valid : v2.error);
  } else {
    console.log(
      "15-18. Credential issuance honest status:",
      credAttempt.ok ? credAttempt.credential.status : credAttempt.error
    );
  }

  console.log("=== DEMO COMPLETE ===");
}

runDemo()
  .catch((err) => {
    console.error("Demo error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
