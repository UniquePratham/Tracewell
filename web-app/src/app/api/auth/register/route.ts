import { UserRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hashServiceId, normaliseServiceId, SERVICE_ID_PATTERN } from "@/lib/identity";

const registerSchema = z.object({
  email: z
    .string()
    .email()
    .transform((value) => value.trim().toLowerCase()),
  name: z.string().trim().min(1).max(120),
  password: z.string().min(8).max(128),
  role: z.nativeEnum(UserRole),
  organisationCode: z.string().trim().min(1).max(64),
  serviceId: z.string().trim().regex(SERVICE_ID_PATTERN),
});

/**
 * Sign-up is a request, never instant access. A new account is created
 * inactive with identityStatus PENDING and no session; it can sign in only
 * after an approver in its own organisation (or a platform administrator)
 * confirms the service ID. The old ALLOW_SELF_REGISTRATION flag granted
 * instant access and is no longer read. SIGNUP_REQUESTS_DISABLED="true"
 * turns sign-up requests off entirely.
 */
function selfRegistrationEnabled(): boolean {
  return process.env.SIGNUP_REQUESTS_DISABLED !== "true";
}

function getClientIp(request: NextRequest): string | null {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    return forwardedFor.split(",")[0]?.trim() || null;
  }
  return request.headers.get("x-real-ip") ?? null;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ipAddress = getClientIp(request);

  if (!selfRegistrationEnabled()) {
    await recordAuditLog({
      action: "AUTH_REGISTER",
      resourceType: "User",
      resourceId: "self-registration",
      outcome: "BLOCKED",
      ipAddress,
      details: { reason: "SELF_REGISTRATION_DISABLED" },
    });
    return NextResponse.json(
      {
        error:
          "Sign-up requests are turned off. Ask your organisation's administrator to create your account.",
      },
      { status: 403 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body" },
      { status: 400 }
    );
  }

  const parsed = registerSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid registration payload",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { email, name, password, role, organisationCode } = parsed.data;
  const serviceId = normaliseServiceId(parsed.data.serviceId);

  // Self-registration must never mint a privileged role. PLATFORM_ADMIN is
  // bootstrapped by the seed; INDEPENDENT_VERIFIER is an audit identity that
  // must be granted by an administrator, not claimed by the registrant.
  if (role === UserRole.PLATFORM_ADMIN || role === UserRole.INDEPENDENT_VERIFIER) {
    await recordAuditLog({
      action: "AUTH_REGISTER",
      resourceType: "User",
      resourceId: email,
      outcome: "BLOCKED",
      ipAddress,
      details: {
        email,
        role,
        organisationCode,
        reason: "PRIVILEGED_ROLE_SELF_REGISTER_FORBIDDEN",
      },
    });
    return NextResponse.json(
      {
        error:
          "This role cannot be self-registered. Ask a Platform Administrator to create the account.",
      },
      { status: 403 }
    );
  }

  const organisation = await prisma.organisation.findUnique({
    where: { code: organisationCode },
  });

  if (!organisation) {
    await recordAuditLog({
      action: "AUTH_REGISTER",
      resourceType: "Organisation",
      resourceId: organisationCode,
      outcome: "FAILURE",
      ipAddress,
      details: { email, role, organisationCode, reason: "ORG_NOT_FOUND" },
    });
    return NextResponse.json(
      { error: `Organisation '${organisationCode}' not found` },
      { status: 404 }
    );
  }

  if (!organisation.isActive || !organisation.isAuthorised) {
    await recordAuditLog({
      organisationId: organisation.id,
      action: "AUTH_REGISTER",
      resourceType: "Organisation",
      resourceId: organisation.id,
      outcome: "BLOCKED",
      ipAddress,
      details: {
        email,
        role,
        organisationCode,
        reason: "ORG_INACTIVE_OR_UNAUTHORISED",
      },
    });
    return NextResponse.json(
      { error: "Organisation is inactive or not authorised" },
      { status: 403 }
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    await recordAuditLog({
      organisationId: organisation.id,
      action: "AUTH_REGISTER",
      resourceType: "User",
      resourceId: existingUser.id,
      outcome: "FAILURE",
      ipAddress,
      details: { email, reason: "EMAIL_ALREADY_EXISTS" },
    });
    return NextResponse.json(
      { error: "An account with this email already exists" },
      { status: 409 }
    );
  }

  const serviceIdHash = hashServiceId(organisation.id, serviceId);
  const clash = await prisma.user.findFirst({
    where: { organisationId: organisation.id, serviceIdHash },
    select: { id: true },
  });
  if (clash) {
    await recordAuditLog({
      organisationId: organisation.id,
      action: "AUTH_REGISTER",
      resourceType: "User",
      resourceId: clash.id,
      outcome: "BLOCKED",
      ipAddress,
      details: { email, reason: "SERVICE_ID_ALREADY_REGISTERED" },
    });
    return NextResponse.json(
      {
        error:
          "This service ID is already registered in this organisation. If it is yours, contact your organisation's approver.",
      },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(password);

  const createdUser = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      role,
      organisationId: organisation.id,
      isActive: false,
      serviceId,
      serviceIdHash,
      identityStatus: "PENDING",
    },
    include: { organisation: true },
  });

  await recordAuditLog({
    actorUserId: createdUser.id,
    organisationId: createdUser.organisationId,
    action: "AUTH_REGISTER",
    resourceType: "User",
    resourceId: createdUser.id,
    outcome: "SUCCESS",
    ipAddress,
    details: {
      email: createdUser.email,
      role: createdUser.role,
      organisationCode: createdUser.organisation.code,
      identityStatus: "PENDING",
    },
  });

  // No session: the account waits for its organisation to verify the service ID.
  return NextResponse.json(
    {
      status: "PENDING",
      organisationName: createdUser.organisation.name,
      email: createdUser.email,
    },
    { status: 202 }
  );
}
