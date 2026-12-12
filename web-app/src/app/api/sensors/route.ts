import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { canAccessSampleForOrg, sampleScopeForUser } from "@/lib/rbac";
import {
  checkIdempotency,
  checkTelemetryThreshold,
  recordBlockedIncident,
  saveIdempotency,
} from "@/lib/errors/engine";
import { appendSampleEvent } from "@/lib/custody/events";
import { sampleRefWhere } from "@/lib/sample-code";

const sensorSchema = z.object({
  sampleId: z.string().min(1),
  temperatureC: z.number().min(-100).max(150),
  humidityPct: z.number().min(0).max(100).optional(),
  location: z.string().max(120).optional(),
  isSimulated: z.boolean().default(true),
});

export async function GET(req: NextRequest) {
  const auth = await requireApiPermission("sample:read");
  if (auth.errorResponse) return auth.errorResponse;

  const sampleId = new URL(req.url).searchParams.get("sampleId");
  const scope = sampleScopeForUser(auth.user);
  const readings = await prisma.sensorReading.findMany({
    where: {
      ...(sampleId ? { sampleId } : {}),
      ...(scope ? { sample: scope } : {}),
    },
    orderBy: { recordedAt: "desc" },
    take: 50,
    include: {
      sample: { select: { id: true, sampleCode: true } },
      recordedBy: { select: { id: true, name: true } },
    },
  });
  return NextResponse.json({ readings });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiPermission("evidence:upload");
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = sensorSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid sensor reading payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  // A double-click must not create a second excursion incident. The client
  // sends an idempotency key; a repeat of the same reading replays the first
  // response instead of writing another reading, incident, and event.
  const idemKey = req.headers.get("x-idempotency-key");
  const idem = await checkIdempotency({
    key: idemKey,
    scope: "sensor:record",
    requestPayload: parsed.data,
  });
  if (idem.hit) {
    if (idem.conflict) {
      return NextResponse.json(
        { error: "Idempotency key reused with a different reading" },
        { status: 409 }
      );
    }
    return NextResponse.json(idem.body, { status: idem.status });
  }

  const sample = await prisma.sample.findFirst({
    where: sampleRefWhere(parsed.data.sampleId),
    include: {
      sampleType: true,
      transfers: { select: { fromOrgId: true, toOrgId: true } },
    },
  });
  if (!sample) {
    return NextResponse.json({ error: "Sample not found" }, { status: 404 });
  }

  const allowed = canAccessSampleForOrg({
    role: auth.user.role,
    userOrgId: auth.user.organisationId,
    sampleCollectionOrgId: sample.collectionOrgId,
    sampleCurrentOrgId: sample.currentOrgId,
    involvedOrgIds: sample.transfers.flatMap((t) => [t.fromOrgId, t.toOrgId]),
  });
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const check = checkTelemetryThreshold({
    temperatureC: parsed.data.temperatureC,
    minTempC: sample.sampleType.minTempC,
    maxTempC: sample.sampleType.maxTempC,
    isSimulated: parsed.data.isSimulated,
  });

  const result = await prisma.$transaction(async (tx) => {
    const reading = await tx.sensorReading.create({
      data: {
        sampleId: sample.id,
        recordedByUserId: auth.user.userId,
        temperatureC: parsed.data.temperatureC,
        humidityPct: parsed.data.humidityPct ?? null,
        location: parsed.data.location ?? null,
        withinThreshold: check.ok,
        isSimulated: parsed.data.isSimulated,
      },
    });

    let alertIncident = null;
    if (!check.ok) {
      alertIncident = await recordBlockedIncident(tx, {
        sampleId: sample.id,
        organisationId: auth.user.organisationId,
        workflowStage: sample.currentStage,
        actorUserId: auth.user.userId,
        ruleResult: check,
      });
      await appendSampleEvent(tx, {
        sampleId: sample.id,
        eventType: "SENSOR_ALERT",
        lifecycleStage: sample.currentStage,
        actorUserId: auth.user.userId,
        fromOrgId: auth.user.organisationId,
        toOrgId: auth.user.organisationId,
        location: parsed.data.location ?? null,
        payloadJson: {
          readingId: reading.id,
          temperatureC: parsed.data.temperatureC,
          minTempC: sample.sampleType.minTempC,
          maxTempC: sample.sampleType.maxTempC,
          isSimulated: parsed.data.isSimulated,
          incidentId: alertIncident.id,
        },
      });
    }
    return { reading, alertIncident };
  });

  const responseBody = {
    reading: result.reading,
    alertIncident: result.alertIncident,
    isSimulated: parsed.data.isSimulated,
  };

  await saveIdempotency({
    key: idemKey,
    scope: "sensor:record",
    requestPayload: parsed.data,
    responseStatus: 201,
    responseBody,
  });

  return NextResponse.json(responseBody, { status: 201 });
}
