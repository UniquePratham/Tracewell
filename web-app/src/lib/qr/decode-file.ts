/**
 * Decodes a QR code from an image or PDF file entirely in the browser.
 * Nothing is uploaded: images go straight to html5-qrcode, PDFs are rendered
 * page by page with pdf.js and each page image is scanned in turn.
 */

export const MAX_QR_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_PAGES = 5;
/** Served by the app itself (public/), pinned to the installed pdfjs-dist version. */
const PDF_WORKER_SRC = "/vendor/pdfjs-4.10.38/pdf.worker.min.mjs";

export type QrFileKind = "image" | "pdf";

export function classifyQrFile(file: { name: string; type: string; size: number }):
  | { ok: true; kind: QrFileKind }
  | { ok: false; error: string } {
  const name = file.name.toLowerCase();
  const isPdf = file.type === "application/pdf" || name.endsWith(".pdf");
  const isImage =
    file.type.startsWith("image/") ||
    /\.(png|jpe?g|gif|webp|bmp)$/.test(name);
  if (!isPdf && !isImage) {
    return { ok: false, error: "Unsupported file. Upload an image (PNG, JPG, WebP) or a PDF." };
  }
  if (file.size > MAX_QR_FILE_BYTES) {
    return { ok: false, error: "File is larger than 10 MB. Upload a smaller image or PDF." };
  }
  return { ok: true, kind: isPdf ? "pdf" : "image" };
}

type Scanner = { scanFile: (file: File, showImage?: boolean) => Promise<string>; clear: () => void };

async function scanImage(scanner: Scanner, file: File): Promise<string | null> {
  try {
    return await scanner.scanFile(file, false);
  } catch {
    return null;
  }
}

async function pdfPagesAsImages(file: File): Promise<File[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: File[] = [];
  try {
    const count = Math.min(doc.numPages, MAX_PDF_PAGES);
    for (let n = 1; n <= count; n++) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      // White backdrop: transparent PDF pages would otherwise scan as black.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      if (blob) pages.push(new File([blob], `${file.name}-page-${n}.png`, { type: "image/png" }));
    }
  } finally {
    void doc.destroy();
  }
  return pages;
}

/**
 * Returns the decoded text, or null when no QR code was found.
 * `elementId` must be an element in the DOM that html5-qrcode can attach to.
 */
export async function decodeQrFromFile(file: File, kind: QrFileKind, elementId: string): Promise<string | null> {
  const { Html5Qrcode } = await import("html5-qrcode");
  const scanner = new Html5Qrcode(elementId) as unknown as Scanner;
  try {
    const images = kind === "pdf" ? await pdfPagesAsImages(file) : [file];
    for (const image of images) {
      const text = await scanImage(scanner, image);
      if (text) return text;
    }
    return null;
  } finally {
    try {
      scanner.clear();
    } catch {
      /* nothing rendered */
    }
  }
}
