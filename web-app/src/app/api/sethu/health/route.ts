import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSethuClient } from "@/lib/sethu/client";

export const dynamic = "force-dynamic";

export interface SethuLivePingResult {
  ok: boolean;
  status?: string;
  error?: string;
  checkedAt: string;
}

/**
 * GET /api/sethu/health
 * Returns cached Sethu health snapshot; pass ?live=1 to execute a live /health ping
 * and persist the resulting state in SethuHealthState.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const isLive = searchParams.get("live") === "1";
  const client = getSethuClient();

  if (!isLive) {
    return NextResponse.json(
      {
        snapshot: client.getHealthSnapshot(),
        livePing: null,
      },
      { status: 200 }
    );
  }

  let livePing: SethuLivePingResult;
  try {
    const result = await client.health();
    livePing = {
      ok: true,
      status: result.status,
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    livePing = {
      ok: false,
      error: err instanceof Error ? err.message : "Sethu health check failed",
      checkedAt: new Date().toISOString(),
    };
  }

  const snapshot = client.getHealthSnapshot();

  const persistedFields = {
    status: snapshot.status,
    lastCheckedAt: snapshot.lastCheckedAt
      ? new Date(snapshot.lastCheckedAt)
      : null,
    retryAfterUntil: snapshot.retryAfterUntil
      ? new Date(snapshot.retryAfterUntil)
      : null,
    lastError: snapshot.lastError,
    requestsLastMinute: snapshot.requestsLastMinute,
  };

  try {
    await prisma.sethuHealthState.upsert({
      where: { id: "singleton" },
      create: {
        id: "singleton",
        ...persistedFields,
      },
      update: persistedFields,
    });
  } catch {
    // Gracefully skip persistence when the database is unavailable or unconfigured.
  }

  return NextResponse.json({ snapshot, livePing }, { status: 200 });
}
