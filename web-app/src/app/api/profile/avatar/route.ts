import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";

// The browser resizes the photo to 256 px before sending it, so a stored image is small.
const MAX_CHARS = 280_000;
const schema = z.object({
  image: z
    .string()
    .max(MAX_CHARS, "Profile photo is too large")
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, "Unsupported file. Use a PNG, JPG or WebP image.")
    .nullable(),
});

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "Invalid upload metadata";
    return NextResponse.json({ error: msg }, { status: msg.includes("large") ? 413 : 400 });
  }
  const image = parsed.data.image;
  await prisma.user.update({
    where: { id: session.userId },
    data: {
      avatarData: image,
      avatarMime: image ? image.slice(5, image.indexOf(";")) : null,
      avatarKey: image ? `db:${session.userId}` : null,
    },
  });
  await recordAuditLog({
    actorUserId: session.userId,
    organisationId: session.organisationId,
    action: image ? "PROFILE_AVATAR_SET" : "PROFILE_AVATAR_REMOVED",
    resourceType: "User",
    resourceId: session.userId,
    outcome: "SUCCESS",
  });
  return NextResponse.json({ ok: true });
}
