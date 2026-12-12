import type { OrganisationType, SampleCategory, UserRole } from "@prisma/client";

export interface SampleTypeSeed {
  code: string;
  category: SampleCategory;
  name: string;
  description: string;
  minTempC: number | null;
  maxTempC: number | null;
  maxTransitHours: number | null;
  mandatoryEvidenceByStage: Record<string, string[]>;
  allowedOrgSequence: OrganisationType[];
  duplicateMatchFields: string[];
}

export const DEFAULT_SAMPLE_TYPES: SampleTypeSeed[] = [
  {
    code: "HC-BLOOD",
    category: "HEALTHCARE",
    name: "Whole Blood Specimen",
    description: "Venous whole blood specimen requiring cold-chain control and tamper-evident seal.",
    minTempC: 2,
    maxTempC: 8,
    maxTransitHours: 24,
    mandatoryEvidenceByStage: {
      SEALED: ["SEAL_EVIDENCE"],
      TESTED: ["CALIBRATION_RECORD", "TEST_REPORT"],
    },
    allowedOrgSequence: ["HOSPITAL", "COLLECTION", "TRANSPORT", "LABORATORY", "TESTING"],
    duplicateMatchFields: ["externalRefHash", "sealId"],
  },
  {
    code: "HC-SALIVA",
    category: "HEALTHCARE",
    name: "Saliva Swab",
    description: "Oral fluid diagnostic specimen.",
    minTempC: 2,
    maxTempC: 25,
    maxTransitHours: 48,
    mandatoryEvidenceByStage: {
      SEALED: ["SEAL_EVIDENCE"],
      TESTED: ["TEST_REPORT"],
    },
    allowedOrgSequence: ["HOSPITAL", "COLLECTION", "TRANSPORT", "LABORATORY", "TESTING"],
    duplicateMatchFields: ["externalRefHash", "sealId"],
  },
  {
    code: "HC-TISSUE",
    category: "HEALTHCARE",
    name: "Histopathology Tissue",
    description: "Fixed or frozen biopsy tissue specimen.",
    minTempC: -20,
    maxTempC: 22,
    maxTransitHours: 48,
    mandatoryEvidenceByStage: {
      SEALED: ["SEAL_EVIDENCE", "PHOTOGRAPH"],
      TESTED: ["CALIBRATION_RECORD", "TEST_REPORT"],
    },
    allowedOrgSequence: ["HOSPITAL", "COLLECTION", "TRANSPORT", "LABORATORY", "TESTING"],
    duplicateMatchFields: ["externalRefHash", "sealId"],
  },
  {
    code: "ENV-WATER",
    category: "ENVIRONMENTAL",
    name: "Potable / Effluent Water Sample",
    description: "Chilled environmental water sample for microbial and heavy-metal assay.",
    minTempC: 1,
    maxTempC: 6,
    maxTransitHours: 24,
    mandatoryEvidenceByStage: {
      SEALED: ["SEAL_EVIDENCE"],
      TESTED: ["CALIBRATION_RECORD", "TEST_REPORT"],
    },
    allowedOrgSequence: ["COLLECTION", "TRANSPORT", "LABORATORY", "TESTING"],
    duplicateMatchFields: ["externalRefHash", "sealId"],
  },
  {
    code: "ENV-SOIL",
    category: "ENVIRONMENTAL",
    name: "Soil Core Specimen",
    description: "Sealed soil core sample for contamination screening.",
    minTempC: 0,
    maxTempC: 25,
    maxTransitHours: 72,
    mandatoryEvidenceByStage: {
      SEALED: ["SEAL_EVIDENCE"],
      TESTED: ["TEST_REPORT"],
    },
    allowedOrgSequence: ["COLLECTION", "TRANSPORT", "LABORATORY", "TESTING"],
    duplicateMatchFields: ["externalRefHash", "sealId"],
  },
  {
    code: "ENV-AIR",
    category: "ENVIRONMENTAL",
    name: "Particulate Air Filter",
    description: "Sealed gravimetric/chemical air filter cassette.",
    minTempC: 5,
    maxTempC: 30,
    maxTransitHours: 96,
    mandatoryEvidenceByStage: {
      SEALED: ["SEAL_EVIDENCE"],
      TESTED: ["CALIBRATION_RECORD", "TEST_REPORT"],
    },
    allowedOrgSequence: ["COLLECTION", "TRANSPORT", "LABORATORY", "TESTING"],
    duplicateMatchFields: ["externalRefHash", "sealId"],
  },
  {
    code: "FOOD-MILK",
    category: "FOOD_SAFETY",
    name: "Raw / Pasteurised Milk Lot",
    description: "Perishable dairy sample requiring strict refrigerated transit.",
    minTempC: 0,
    maxTempC: 4,
    maxTransitHours: 18,
    mandatoryEvidenceByStage: {
      SEALED: ["SEAL_EVIDENCE"],
      TESTED: ["TEST_REPORT"],
    },
    allowedOrgSequence: ["COLLECTION", "TRANSPORT", "LABORATORY", "TESTING"],
    duplicateMatchFields: ["externalRefHash", "sealId"],
  },
  {
    code: "FOOD-VEG",
    category: "FOOD_SAFETY",
    name: "Fresh Produce Sample",
    description: "Agricultural produce specimen for pesticide residue testing.",
    minTempC: 2,
    maxTempC: 10,
    maxTransitHours: 36,
    mandatoryEvidenceByStage: {
      SEALED: ["SEAL_EVIDENCE"],
      TESTED: ["TEST_REPORT"],
    },
    allowedOrgSequence: ["COLLECTION", "TRANSPORT", "LABORATORY", "TESTING"],
    duplicateMatchFields: ["externalRefHash", "sealId"],
  },
  {
    code: "FOOD-PACKAGED",
    category: "FOOD_SAFETY",
    name: "Packaged Food Batch",
    description: "Sealed retail food batch for regulatory safety inspection.",
    minTempC: 5,
    maxTempC: 25,
    maxTransitHours: 120,
    mandatoryEvidenceByStage: {
      SEALED: ["SEAL_EVIDENCE"],
      TESTED: ["TEST_REPORT"],
    },
    allowedOrgSequence: ["COLLECTION", "TRANSPORT", "LABORATORY", "TESTING"],
    duplicateMatchFields: ["externalRefHash", "sealId"],
  },
  {
    code: "PHARMA-BATCH",
    category: "PHARMACEUTICALS",
    name: "Medicine Batch Specimen",
    description: "Finished pharmaceutical dosage batch for potency and sterility QA.",
    minTempC: 15,
    maxTempC: 25,
    maxTransitHours: 72,
    mandatoryEvidenceByStage: {
      SEALED: ["SEAL_EVIDENCE", "DOCUMENT"],
      TESTED: ["CALIBRATION_RECORD", "TEST_REPORT"],
    },
    allowedOrgSequence: ["COLLECTION", "TRANSPORT", "LABORATORY", "TESTING"],
    duplicateMatchFields: ["externalRefHash", "sealId"],
  },
  {
    code: "FOR-PHYSICAL",
    category: "FORENSICS",
    name: "Physical Forensic Exhibit",
    description: "Tamper-sealed physical forensic exhibit with strict chain of custody.",
    minTempC: 10,
    maxTempC: 28,
    maxTransitHours: 168,
    mandatoryEvidenceByStage: {
      SEALED: ["SEAL_EVIDENCE", "PHOTOGRAPH"],
      TESTED: ["CALIBRATION_RECORD", "TEST_REPORT"],
    },
    allowedOrgSequence: ["COLLECTION", "TRANSPORT", "LABORATORY", "TESTING"],
    duplicateMatchFields: ["externalRefHash", "sealId"],
  },
  {
    code: "FOR-DIGITAL",
    category: "FORENSICS",
    name: "Digital Forensic Media Image",
    description: "Write-blocked forensic disk/media image with cryptographic hash sealing.",
    minTempC: 10,
    maxTempC: 30,
    maxTransitHours: 168,
    mandatoryEvidenceByStage: {
      SEALED: ["SEAL_EVIDENCE", "DOCUMENT"],
      TESTED: ["TEST_REPORT"],
    },
    allowedOrgSequence: ["COLLECTION", "TRANSPORT", "LABORATORY", "TESTING"],
    duplicateMatchFields: ["externalRefHash", "sealId"],
  },
];

export interface OrganisationSeed {
  code: string;
  name: string;
  orgType: OrganisationType;
  isAuthorised: boolean;
}

export const DEFAULT_ORGANISATIONS: OrganisationSeed[] = [
  { code: "ADMIN-ORG", name: "TRACEWELL Platform Governance", orgType: "ADMIN", isAuthorised: true },
  { code: "HOSP-A", name: "Hospital A", orgType: "HOSPITAL", isAuthorised: true },
  { code: "COLL-DEPT", name: "Collection Department (Hospital A)", orgType: "COLLECTION", isAuthorised: true },
  { code: "TRANS-ORG", name: "ColdChain Transport Organisation", orgType: "TRANSPORT", isAuthorised: true },
  { code: "LAB-B", name: "Diagnostic Laboratory B", orgType: "LABORATORY", isAuthorised: true },
  { code: "TEST-DEPT", name: "Testing Department (Laboratory B)", orgType: "TESTING", isAuthorised: true },
  { code: "AUDIT-VERIFIER", name: "Independent Verification Authority", orgType: "VERIFIER", isAuthorised: true },
  { code: "UNAUTH-LAB-X", name: "Unregistered External Lab X", orgType: "LABORATORY", isAuthorised: false },
];

export interface DemoUserSeed {
  email: string;
  /** May approve service ID sign-ups for their own organisation. */
  canApproveMembers?: boolean;
  name: string;
  role: UserRole;
  orgCode: string;
}

export const DEFAULT_DEMO_USERS: DemoUserSeed[] = [
  { email: "admin@tracewell.demo", name: "Asha Rao (Platform Admin)", role: "PLATFORM_ADMIN", orgCode: "ADMIN-ORG" , canApproveMembers: true },
  { email: "collector@hospital-a.demo", name: "Dr. Kiran Patel (Collection Officer)", role: "COLLECTION_OFFICER", orgCode: "HOSP-A" , canApproveMembers: true },
  { email: "courier@transport.demo", name: "Rohan Verma (Transport Personnel)", role: "TRANSPORT_PERSONNEL", orgCode: "TRANS-ORG" , canApproveMembers: true },
  { email: "reception@lab-b.demo", name: "Meera Nair (Lab Reception Officer)", role: "LAB_RECEPTION_OFFICER", orgCode: "LAB-B" , canApproveMembers: true },
  { email: "tech@lab-b.demo", name: "Vikram Iyer (Lab Technician)", role: "LAB_TECHNICIAN", orgCode: "LAB-B" },
  { email: "verifier@audit.demo", name: "Neha Sen (Independent Verifier)", role: "INDEPENDENT_VERIFIER", orgCode: "AUDIT-VERIFIER" , canApproveMembers: true },
];
