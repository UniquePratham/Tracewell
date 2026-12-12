import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/auth";
import { updateCredentialLifecycleStatus } from "@/lib/sethu/credentials";

const actionSchema = z.object({
  action: z.enum(["REVOKE", "SUSPEND", "REINSTATE"]),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiPermission("sethu:revoke_credential");
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid status action payload" },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const result = await updateCredentialLifecycleStatus({
    credentialId: id,
    action: parsed.data.action,
    actorUserId: auth.user.userId,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    credential: result.credential,
    outboxSummary: result.outboxSummary,
  });
}
