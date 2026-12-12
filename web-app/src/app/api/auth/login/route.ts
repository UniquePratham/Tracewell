import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
  type SessionUser,
} from "@/lib/auth";
import { prisma } from "@/lib/db";

const loginSchema = z.object({
  email: z
    .string()
    .email()
    .transform((value) => value.trim().toLowerCase()),
  password: z.string().min(1),
});

function getClientIp(request: NextRequest): string | null {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    return forwardedFor.split(",")[0]?.trim() || null;
  }
  return request.headers.get("x-real-ip") ?? null;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ipAddress = getClientIp(request);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body" },
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid login payload",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({
    where: { email },
    include: { organisation: true },
  });

  if (!user) {
    await recordAuditLog({
      action: "AUTH_LOGIN",
      resourceType: "User",
      resourceId: email,
      outcome: "FAILURE",
      ipAddress,
      details: { email, reason: "USER_NOT_FOUND" },
    });
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 }
    );
  }

  const passwordMatches = await verifyPassword(password, user.passwordHash);
  if (!passwordMatches) {
    await recordAuditLog({
      actorUserId: user.id,
      organisationId: user.organisationId,
      action: "AUTH_LOGIN",
      resourceType: "User",
      resourceId: user.id,
      outcome: "FAILURE",
      ipAddress,
      details: { email, reason: "INVALID_PASSWORD" },
    });
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 }
    );
  }

  if (!user.isActive) {
    await recordAuditLog({
      actorUserId: user.id,
      organisationId: user.organisationId,
      action: "AUTH_LOGIN",
      resourceType: "User",
      resourceId: user.id,
      outcome: "BLOCKED",
      ipAddress,
      details: { email, reason: user.identityStatus === "PENDING" ? "IDENTITY_PENDING" : user.identityStatus === "REJECTED" ? "IDENTITY_REJECTED" : "USER_INACTIVE" },
    });
    const orgName = user.organisation?.name ?? "your organisation";
    const message =
      user.identityStatus === "PENDING"
        ? `Your service ID is waiting for verification by ${orgName}. You can sign in once it is approved.`
        : user.identityStatus === "REJECTED"
          ? `${orgName} could not verify your service ID${user.identityNote ? `: ${user.identityNote}` : ""}. Contact your organisation's approver.`
          : "User account is inactive";
    return NextResponse.json({ error: message, identityStatus: user.identityStatus ?? null }, { status: 403 });
  }

  const sessionUser: SessionUser = {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    organisationId: user.organisationId,
    organisationCode: user.organisation.code,
    organisationName: user.organisation.name,
  };

  const token = await signSessionToken(sessionUser);

  await recordAuditLog({
    actorUserId: user.id,
    organisationId: user.organisationId,
    action: "AUTH_LOGIN",
    resourceType: "User",
    resourceId: user.id,
    outcome: "SUCCESS",
    ipAddress,
    details: {
      email: user.email,
      role: user.role,
      organisationCode: user.organisation.code,
    },
  });

  const response = NextResponse.json({ user: sessionUser }, { status: 200 });
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24,
  });

  return response;
}
