import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { UserRole } from "@prisma/client";
import { getServerEnv } from "./env";
import { hasPermission, type Permission } from "./rbac";

export const SESSION_COOKIE_NAME = "tracewell_session";

export interface SessionUser {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  organisationId: string;
  organisationCode: string;
  organisationName: string;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  const secret = new TextEncoder().encode(getServerEnv().SESSION_SECRET);
  return new SignJWT({ ...user })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.userId)
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(secret);
}

export async function verifySessionToken(
  token: string
): Promise<SessionUser | null> {
  try {
    const secret = new TextEncoder().encode(getServerEnv().SESSION_SECRET);
    const { payload } = await jwtVerify(token, secret);
    if (
      typeof payload.userId !== "string" ||
      typeof payload.role !== "string" ||
      typeof payload.organisationId !== "string"
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      email: String(payload.email ?? ""),
      name: String(payload.name ?? ""),
      role: payload.role as UserRole,
      organisationId: payload.organisationId,
      organisationCode: String(payload.organisationCode ?? ""),
      organisationName: String(payload.organisationName ?? ""),
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireApiPermission(
  permission: Permission
): Promise<
  { user: SessionUser; errorResponse?: never } | { user?: never; errorResponse: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }
  if (!hasPermission(user.role, permission)) {
    return {
      errorResponse: NextResponse.json(
        {
          error: `Forbidden: role ${user.role} lacks permission ${permission}`,
        },
        { status: 403 }
      ),
    };
  }
  return { user };
}
