import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  DEFAULT_DEMO_USERS,
  DEFAULT_ORGANISATIONS,
  DEFAULT_SAMPLE_TYPES,
} from "./seed-config";

const prisma = new PrismaClient();

export async function seedDatabase() {
  for (const org of DEFAULT_ORGANISATIONS) {
    await prisma.organisation.upsert({
      where: { code: org.code },
      create: org,
      update: {
        name: org.name,
        orgType: org.orgType,
        isAuthorised: org.isAuthorised,
      },
    });
  }

  for (const st of DEFAULT_SAMPLE_TYPES) {
    await prisma.sampleType.upsert({
      where: { code: st.code },
      create: {
        code: st.code,
        category: st.category,
        name: st.name,
        description: st.description,
        minTempC: st.minTempC,
        maxTempC: st.maxTempC,
        maxTransitHours: st.maxTransitHours,
        mandatoryEvidenceByStage: st.mandatoryEvidenceByStage,
        allowedOrgSequence: st.allowedOrgSequence,
        duplicateMatchFields: st.duplicateMatchFields,
      },
      update: {
        name: st.name,
        description: st.description,
        minTempC: st.minTempC,
        maxTempC: st.maxTempC,
        maxTransitHours: st.maxTransitHours,
        mandatoryEvidenceByStage: st.mandatoryEvidenceByStage,
        allowedOrgSequence: st.allowedOrgSequence,
      },
    });
  }

  const passwordHash = await bcrypt.hash("TracewellDemo#2026", 10);

  for (const u of DEFAULT_DEMO_USERS) {
    const org = await prisma.organisation.findUnique({
      where: { code: u.orgCode },
    });
    if (!org) continue;

    await prisma.user.upsert({
      where: { email: u.email },
      create: {
        email: u.email,
        name: u.name,
        passwordHash,
        role: u.role,
        organisationId: org.id,
        isActive: true,
        canApproveMembers: u.canApproveMembers ?? null,
      },
      update: {
        name: u.name,
        role: u.role,
        organisationId: org.id,
        canApproveMembers: u.canApproveMembers ?? null,
      },
    });
  }

  console.log("TRACEWELL seed complete: 8 organisations, 12 sample types, 6 demo users.");
}

seedDatabase()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
