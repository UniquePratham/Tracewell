import { describe, expect, it, vi } from "vitest";
import { appendSampleEvent, type DbExecutor } from "@/lib/custody/events";

/**
 * A unique-constraint error aborts a Postgres transaction, so the append must
 * serialise writers with a row lock on the sample before it reads the tail.
 */
describe("appendSampleEvent locking", () => {
  it("locks the sample row before reading the event tail", async () => {
    const calls: string[] = [];
    const db = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        calls.push(`lock:${strings.join("?")}`);
        return [];
      }),
      sampleEvent: {
        findFirst: vi.fn(async () => {
          calls.push("read-tail");
          return { sequenceNumber: 3, currentEventHash: "a".repeat(64) };
        }),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          calls.push("create");
          return { id: "evt-4", ...data };
        }),
      },
    } as unknown as DbExecutor;

    const event = await appendSampleEvent(db, {
      sampleId: "sample-1",
      eventType: "TEST",
    });

    expect(calls[0]).toMatch(/FOR UPDATE/);
    expect(calls.slice(1)).toEqual(["read-tail", "create"]);
    expect(event).toMatchObject({ sequenceNumber: 4, previousEventHash: "a".repeat(64) });
  });
});
