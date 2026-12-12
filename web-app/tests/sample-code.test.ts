import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  decodeSampleParam,
  normaliseSampleCode,
  sampleRefWhere,
  samplePath,
} from "@/lib/sample-code";

const codeOf = (ref: string) =>
  (sampleRefWhere(ref).OR[1] as { sampleCode: { equals: string; mode: string } }).sampleCode;

describe("sample codes with spaces", () => {
  it("finds 'WBS 102' from the raw code, the encoded param and odd spacing or case", () => {
    for (const ref of ["WBS 102", "WBS%20102", "wbs 102", "  WBS   102 ", "wbs%20%20102"]) {
      expect(codeOf(ref)).toEqual({ equals: "WBS 102", mode: "insensitive" });
    }
  });

  it("still matches a sample by its id", () => {
    expect(sampleRefWhere("cmabc123").OR[0]).toEqual({ id: "cmabc123" });
  });

  it("decodes a param once and never twice", () => {
    expect(decodeSampleParam("WBS%20102")).toBe("WBS 102");
    expect(decodeSampleParam("WBS%2520102")).toBe("WBS%20102");
    expect(decodeSampleParam("TW-001")).toBe("TW-001");
  });

  it("keeps a malformed % sequence as typed instead of throwing", () => {
    expect(() => decodeSampleParam("WBS%E0%A4%A")).not.toThrow();
    expect(decodeSampleParam("WBS%E0%A4%A")).toBe("WBS%E0%A4%A");
    expect(() => sampleRefWhere("100%")).not.toThrow();
  });

  it("stores new codes in one canonical form", () => {
    expect(normaliseSampleCode("  wbs   102 ")).toBe("WBS 102");
    const service = readFileSync(join(__dirname, "..", "src/lib/samples/service.ts"), "utf8");
    expect(service).toContain("const sampleCode = normaliseSampleCode(");
  });

  it("builds sample links encoded exactly once", () => {
    expect(samplePath("WBS 102")).toBe("/samples/WBS%20102");
    expect(samplePath("WBS 102", "/timeline")).toBe("/samples/WBS%20102/timeline");
  });

  it("decodes the route param on the sample pages before using it", () => {
    const page = readFileSync(join(__dirname, "..", "src/app/samples/[id]/page.tsx"), "utf8");
    expect(page).toContain("decodeSampleParam(params.id)");
    const timeline = readFileSync(join(__dirname, "..", "src/app/samples/[id]/timeline/page.tsx"), "utf8");
    expect(timeline).toContain("decodeSampleParam(params.id)");
  });

  it("has no unencoded sample links left in the pages", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? walk(p) : p.endsWith(".tsx") ? [p] : [];
      });
    const offenders = walk(join(__dirname, "..", "src")).filter((f) =>
      /\/samples\/\$\{(?!encodeURIComponent)/.test(readFileSync(f, "utf8"))
    );
    expect(offenders).toEqual([]);
  });

  it("sends every sample lookup through the tolerant helper", () => {
    const files = [
      "src/lib/rbac.ts",
      "src/lib/samples/service.ts",
      "src/lib/samples/lineage.ts",
      "src/lib/custody/handover.ts",
      "src/app/api/samples/[id]/events/route.ts",
      "src/app/api/samples/[id]/correct/route.ts",
      "src/app/api/samples/[id]/sethu-asset/route.ts",
    ];
    for (const f of files) {
      const src = readFileSync(join(__dirname, "..", f), "utf8");
      expect(src, f).toContain("sampleRefWhere(");
      expect(src, f).not.toMatch(/sampleCode: (id|params\.sampleId)\b/);
    }
  });
});
