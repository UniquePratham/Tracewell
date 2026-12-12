import { UserRole } from "@prisma/client";
import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type SessionUser,
} from "@/lib/auth";
import {
  assertSampleAccess,
  canAccessSampleForOrg,
  hasPermission,
  ROLE_PERMISSIONS,
  sampleScopeForUser,
  type Permission,
} from "@/lib/rbac";

const ALL_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.COLLECTION_OFFICER,
  UserRole.TRANSPORT_PERSONNEL,
  UserRole.LAB_RECEPTION_OFFICER,
  UserRole.LAB_TECHNICIAN,
  UserRole.INDEPENDENT_VERIFIER,
];

describe("RBAC hasPermission", () => {
  it("grants all platform permissions to PLATFORM_ADMIN", () => {
    const allPermissions = ROLE_PERMISSIONS.PLATFORM_ADMIN;
    expect(allPermissions.length).toBeGreaterThan(0);
    for (const permission of allPermissions) {
      expect(hasPermission(UserRole.PLATFORM_ADMIN, permission)).toBe(true);
    }
  });

  it("grants collection, sealing, and dispatch permissions to COLLECTION_OFFICER but blocks transport/testing/admin", () => {
    expect(hasPermission(UserRole.COLLECTION_OFFICER, "sample:register")).toBe(
      true
    );
    expect(hasPermission(UserRole.COLLECTION_OFFICER, "sample:collect")).toBe(
      true
    );
    expect(hasPermission(UserRole.COLLECTION_OFFICER, "sample:seal")).toBe(true);
    expect(hasPermission(UserRole.COLLECTION_OFFICER, "transfer:initiate")).toBe(
      true
    );
    expect(hasPermission(UserRole.COLLECTION_OFFICER, "evidence:upload")).toBe(
      true
    );

    expect(hasPermission(UserRole.COLLECTION_OFFICER, "transfer:pickup")).toBe(
      false
    );
    expect(hasPermission(UserRole.COLLECTION_OFFICER, "transfer:receive")).toBe(
      false
    );
    expect(
      hasPermission(UserRole.COLLECTION_OFFICER, "sample:process_and_test")
    ).toBe(false);
    expect(
      hasPermission(UserRole.COLLECTION_OFFICER, "admin:organisations")
    ).toBe(false);
    expect(hasPermission(UserRole.COLLECTION_OFFICER, "sethu:manage")).toBe(
      false
    );
  });

  it("allows TRANSPORT_PERSONNEL to pickup and upload evidence, and denies testing/admin/register/receive", () => {
    expect(hasPermission(UserRole.TRANSPORT_PERSONNEL, "sample:read")).toBe(
      true
    );
    expect(hasPermission(UserRole.TRANSPORT_PERSONNEL, "transfer:pickup")).toBe(
      true
    );
    expect(hasPermission(UserRole.TRANSPORT_PERSONNEL, "evidence:upload")).toBe(
      true
    );
    expect(hasPermission(UserRole.TRANSPORT_PERSONNEL, "verify:run")).toBe(
      true
    );

    const deniedForTransport: Permission[] = [
      "sample:register",
      "sample:collect",
      "sample:seal",
      "sample:split_aliquot",
      "sample:process_and_test",
      "sample:archive",
      "transfer:initiate",
      "transfer:receive",
      "incident:resolve",
      "sethu:manage",
      "sethu:revoke_credential",
      "admin:organisations",
      "admin:audit_logs",
      "admin:templates",
    ];
    for (const permission of deniedForTransport) {
      expect(hasPermission(UserRole.TRANSPORT_PERSONNEL, permission)).toBe(
        false
      );
    }
  });

  it("grants receive/initiate/resolve to LAB_RECEPTION_OFFICER but blocks pickup/register/testing", () => {
    expect(
      hasPermission(UserRole.LAB_RECEPTION_OFFICER, "transfer:receive")
    ).toBe(true);
    expect(
      hasPermission(UserRole.LAB_RECEPTION_OFFICER, "transfer:initiate")
    ).toBe(true);
    expect(
      hasPermission(UserRole.LAB_RECEPTION_OFFICER, "incident:resolve")
    ).toBe(true);

    expect(
      hasPermission(UserRole.LAB_RECEPTION_OFFICER, "transfer:pickup")
    ).toBe(false);
    expect(
      hasPermission(UserRole.LAB_RECEPTION_OFFICER, "sample:register")
    ).toBe(false);
    expect(
      hasPermission(UserRole.LAB_RECEPTION_OFFICER, "sample:process_and_test")
    ).toBe(false);
    expect(
      hasPermission(UserRole.LAB_RECEPTION_OFFICER, "admin:organisations")
    ).toBe(false);
  });

  it("grants aliquot split, testing, and archive to LAB_TECHNICIAN but blocks register/pickup/receive/admin", () => {
    expect(hasPermission(UserRole.LAB_TECHNICIAN, "sample:split_aliquot")).toBe(
      true
    );
    expect(
      hasPermission(UserRole.LAB_TECHNICIAN, "sample:process_and_test")
    ).toBe(true);
    expect(hasPermission(UserRole.LAB_TECHNICIAN, "sample:archive")).toBe(true);

    expect(hasPermission(UserRole.LAB_TECHNICIAN, "sample:register")).toBe(
      false
    );
    expect(hasPermission(UserRole.LAB_TECHNICIAN, "transfer:pickup")).toBe(
      false
    );
    expect(hasPermission(UserRole.LAB_TECHNICIAN, "transfer:receive")).toBe(
      false
    );
    expect(hasPermission(UserRole.LAB_TECHNICIAN, "admin:organisations")).toBe(
      false
    );
  });

  it("restricts INDEPENDENT_VERIFIER to read/verify/audit_logs and blocks register/test/receive", () => {
    expect(hasPermission(UserRole.INDEPENDENT_VERIFIER, "sample:read")).toBe(
      true
    );
    expect(hasPermission(UserRole.INDEPENDENT_VERIFIER, "evidence:read")).toBe(
      true
    );
    expect(hasPermission(UserRole.INDEPENDENT_VERIFIER, "incident:read")).toBe(
      true
    );
    expect(hasPermission(UserRole.INDEPENDENT_VERIFIER, "verify:run")).toBe(
      true
    );
    expect(
      hasPermission(UserRole.INDEPENDENT_VERIFIER, "admin:audit_logs")
    ).toBe(true);

    const deniedForVerifier: Permission[] = [
      "sample:register",
      "sample:collect",
      "sample:seal",
      "sample:split_aliquot",
      "sample:process_and_test",
      "sample:archive",
      "transfer:initiate",
      "transfer:pickup",
      "transfer:receive",
      "evidence:upload",
      "incident:resolve",
      "sethu:manage",
      "sethu:issue_credential",
      "sethu:revoke_credential",
      "admin:organisations",
      "admin:templates",
    ];
    for (const permission of deniedForVerifier) {
      expect(hasPermission(UserRole.INDEPENDENT_VERIFIER, permission)).toBe(
        false
      );
    }
  });

  it("covers all 6 UserRole enum values in ROLE_PERMISSIONS", () => {
    expect(Object.keys(ROLE_PERMISSIONS).sort()).toEqual(
      [...ALL_ROLES].sort()
    );
    expect(
      hasPermission("UNKNOWN_ROLE" as UserRole, "sample:read")
    ).toBe(false);
  });
});

describe("RBAC canAccessSampleForOrg", () => {
  const scopedRoles: UserRole[] = [
    UserRole.COLLECTION_OFFICER,
    UserRole.TRANSPORT_PERSONNEL,
    UserRole.LAB_RECEPTION_OFFICER,
    UserRole.LAB_TECHNICIAN,
  ];

  it("allows global read for PLATFORM_ADMIN and INDEPENDENT_VERIFIER across unrelated orgs", () => {
    for (const role of [
      UserRole.PLATFORM_ADMIN,
      UserRole.INDEPENDENT_VERIFIER,
    ]) {
      expect(
        canAccessSampleForOrg({
          role,
          userOrgId: "org-verifier",
          sampleCollectionOrgId: "org-hospital",
          sampleCurrentOrgId: "org-lab",
          involvedOrgIds: ["org-transport"],
        })
      ).toBe(true);
    }
  });

  it("allows access when user belongs to collection org, current org, or involved org", () => {
    for (const role of scopedRoles) {
      expect(
        canAccessSampleForOrg({
          role,
          userOrgId: "org-collection",
          sampleCollectionOrgId: "org-collection",
          sampleCurrentOrgId: "org-lab",
        })
      ).toBe(true);

      expect(
        canAccessSampleForOrg({
          role,
          userOrgId: "org-lab",
          sampleCollectionOrgId: "org-collection",
          sampleCurrentOrgId: "org-lab",
        })
      ).toBe(true);

      expect(
        canAccessSampleForOrg({
          role,
          userOrgId: "org-transport",
          sampleCollectionOrgId: "org-collection",
          sampleCurrentOrgId: "org-lab",
          involvedOrgIds: ["org-collection", "org-transport", "org-lab"],
        })
      ).toBe(true);
    }
  });

  it("enforces cross-org isolation for unrelated organisations", () => {
    for (const role of scopedRoles) {
      expect(
        canAccessSampleForOrg({
          role,
          userOrgId: "org-other",
          sampleCollectionOrgId: "org-collection",
          sampleCurrentOrgId: "org-lab",
          involvedOrgIds: ["org-transport"],
        })
      ).toBe(false);

      expect(
        canAccessSampleForOrg({
          role,
          userOrgId: "org-other",
          sampleCollectionOrgId: "org-collection",
          sampleCurrentOrgId: null,
        })
      ).toBe(false);
    }
  });
});

describe("RBAC assertSampleAccess", () => {
  const sample = {
    id: "s1",
    sampleCode: "TW-001",
    collectionOrgId: "org-collection",
    currentOrgId: "org-lab",
    currentStage: "RECEIVED" as const,
    sealIntact: true,
    transfers: [{ fromOrgId: "org-collection", toOrgId: "org-lab" }],
  };

  it("denies an unrelated organisation even when it holds a valid session", () => {
    expect(
      assertSampleAccess(
        { role: UserRole.LAB_TECHNICIAN, organisationId: "org-other" },
        sample
      )
    ).toBe(false);
  });

  it("allows the collection org, the current org, and a transfer party", () => {
    for (const org of ["org-collection", "org-lab"]) {
      expect(
        assertSampleAccess(
          { role: UserRole.LAB_TECHNICIAN, organisationId: org },
          sample
        )
      ).toBe(true);
    }
  });

  it("allows platform-wide roles regardless of organisation", () => {
    for (const role of [
      UserRole.PLATFORM_ADMIN,
      UserRole.INDEPENDENT_VERIFIER,
    ]) {
      expect(
        assertSampleAccess({ role, organisationId: "org-other" }, sample)
      ).toBe(true);
    }
  });
});

describe("RBAC sampleScopeForUser", () => {
  it("returns no filter for platform-wide roles", () => {
    expect(
      sampleScopeForUser({
        role: UserRole.PLATFORM_ADMIN,
        organisationId: "org-any",
      })
    ).toBeNull();
    expect(
      sampleScopeForUser({
        role: UserRole.INDEPENDENT_VERIFIER,
        organisationId: "org-any",
      })
    ).toBeNull();
  });

  it("scopes every other role to its own organisation", () => {
    const scope = sampleScopeForUser({
      role: UserRole.LAB_TECHNICIAN,
      organisationId: "org-lab",
    });
    expect(scope).not.toBeNull();
    const serialized = JSON.stringify(scope);
    expect(serialized).toContain("org-lab");
    expect(serialized).toContain("collectionOrgId");
    expect(serialized).toContain("currentOrgId");
  });
});

describe("Auth password hashing and verification", () => {
  it("hashes passwords with bcrypt and verifies matching vs non-matching passwords", async () => {
    const plain = "Tracewell#2026!";
    const hash1 = await hashPassword(plain);
    const hash2 = await hashPassword(plain);

    expect(hash1).not.toBe(plain);
    expect(hash1).not.toBe(hash2);
    expect(await verifyPassword(plain, hash1)).toBe(true);
    expect(await verifyPassword("WrongPassword123", hash1)).toBe(false);
  });
});

describe("Auth JWT session signing and verification", () => {
  const sampleSession: SessionUser = {
    userId: "user_123",
    email: "officer@cityhospital.org",
    name: "Asha Rao",
    role: UserRole.COLLECTION_OFFICER,
    organisationId: "org_hospital_1",
    organisationCode: "CITY-HOSP",
    organisationName: "City General Hospital",
  };

  it("signs a session token and verifies it back to the original SessionUser", async () => {
    const token = await signSessionToken(sampleSession);
    expect(token.split(".")).toHaveLength(3);

    const verified = await verifySessionToken(token);
    expect(verified).toEqual(sampleSession);
  });

  it("rejects tampered tokens, malformed tokens, and tokens signed with a different secret", async () => {
    const token = await signSessionToken(sampleSession);
    const [header, payload, signature] = token.split(".");

    // 1. Tamper with payload while keeping original signature
    const decodedPayload = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as Record<string, unknown>;
    decodedPayload.role = UserRole.PLATFORM_ADMIN;
    const tamperedPayload = Buffer.from(
      JSON.stringify(decodedPayload)
    ).toString("base64url");
    const tamperedToken = `${header}.${tamperedPayload}.${signature}`;
    expect(await verifySessionToken(tamperedToken)).toBeNull();

    // 2. Tamper with signature. Change the first character: the last one of a
    // 43-character base64url HS256 signature carries two padding bits, so
    // swapping "A" for "B" there can decode to the same bytes (a 1-in-64 flake).
    const mutatedSig =
      (signature.startsWith("A") ? "B" : "A") + signature.slice(1);
    expect(
      await verifySessionToken(`${header}.${payload}.${mutatedSig}`)
    ).toBeNull();

    // 3. Malformed token
    expect(await verifySessionToken("not-a-jwt")).toBeNull();

    // 4. Token signed with a different secret
    const wrongSecret = new TextEncoder().encode(
      "completely-different-secret-key-for-test"
    );
    const foreignToken = await new SignJWT({ ...sampleSession })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(sampleSession.userId)
      .setIssuedAt()
      .setExpirationTime("24h")
      .sign(wrongSecret);
    expect(await verifySessionToken(foreignToken)).toBeNull();
  });
});
