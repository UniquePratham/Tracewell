import { describe, expect, it } from "vitest";
import { classifyQrFile, MAX_QR_FILE_BYTES } from "@/lib/qr/decode-file";

describe("QR file upload checks", () => {
  it("accepts images and PDFs", () => {
    expect(classifyQrFile({ name: "label.png", type: "image/png", size: 1000 })).toEqual({ ok: true, kind: "image" });
    expect(classifyQrFile({ name: "photo.JPG", type: "", size: 1000 })).toEqual({ ok: true, kind: "image" });
    expect(classifyQrFile({ name: "manifest.pdf", type: "application/pdf", size: 1000 })).toEqual({ ok: true, kind: "pdf" });
  });

  it("rejects other file types", () => {
    const r = classifyQrFile({ name: "notes.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 10 });
    expect(r.ok).toBe(false);
  });

  it("rejects files over 10 MB", () => {
    const r = classifyQrFile({ name: "big.png", type: "image/png", size: MAX_QR_FILE_BYTES + 1 });
    expect(r).toMatchObject({ ok: false });
  });
});
