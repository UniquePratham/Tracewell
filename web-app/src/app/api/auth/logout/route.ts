import { NextRequest, NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getSessionUser, SESSION_COOKIE_NAME } from "@/lib/auth";

function getClientIp(request: NextRequest): string | null {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    return forwardedFor.split(",")[0]?.trim() || null;
  }
  return request.headers.get("x-real-ip") ?? null;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const user = await getSessionUser();

  if (user) {
    await recordAuditLog({
      actorUserId: user.userId,
      organisationId: user.organisationId,
      action: "AUTH_LOGOUT",
      resourceType: "User",
      resourceId: user.userId,
      outcome: "SUCCESS",
      ipAddress: getClientIp(request),
      details: { email: user.email },
    });
  }

  const response = NextResponse.json(
    { ok: true },
    { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
  );
  // Same name and attributes as the login route sets, so the browser replaces
  // (and with maxAge 0, deletes) that exact cookie.
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });

  return response;
}
