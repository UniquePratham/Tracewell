"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Camera, CameraOff, CheckCircle2, FileUp, Loader2, QrCode, ScanLine } from "lucide-react";
import { Button, INPUT_CLASS } from "@/components/ui/primitives";
import { classifyQrFile, decodeQrFromFile } from "@/lib/qr/decode-file";

export function QrScannerPanel({
  onDetected,
  placeholder = "Scan QR or enter sample/transfer code (e.g. TW-001 or twq_...)",
}: {
  onDetected: (value: string) => void;
  placeholder?: string;
}) {
  const containerId = useId().replace(/:/g, "");
  const inputId = `${containerId}-manual`;
  const [manualValue, setManualValue] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [phase, setPhase] = useState<"idle" | "starting" | "live" | "blocked" | "found">("idle");
  const [manualError, setManualError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<{ stop: () => Promise<void> } | null>(null);
  const fileInputId = `${containerId}-file`;
  const fileScanId = `${containerId}-filescan`;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [decoding, setDecoding] = useState(false);
  const [fileMessage, setFileMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        void scannerRef.current.stop().catch(() => null);
      }
    };
  }, []);

  async function startCamera() {
    setCameraError(null);
    setPhase("starting");
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const qr = new Html5Qrcode(containerId);
      scannerRef.current = qr;
      setCameraActive(true);
      await qr.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: (w: number, h: number) => {
            const side = Math.max(120, Math.floor(Math.min(w, h) * 0.62));
            return { width: side, height: side };
          },
        },
        (decodedText) => {
          setPhase("found");
          onDetected(decodedText);
          void stopCamera(true);
        },
        () => {}
      );
      setPhase("live");
    } catch {
      setCameraActive(false);
      scannerRef.current = null;
      setPhase("blocked");
      setCameraError(
        "Your camera isn't available here. Upload a photo of the label or paste its token below."
      );
    }
  }

  async function stopCamera(found = false) {
    if (scannerRef.current) {
      await scannerRef.current.stop().catch(() => null);
      scannerRef.current = null;
    }
    setCameraActive(false);
    if (!found) setPhase((p) => (p === "found" ? p : "idle"));
  }

  async function handleFile(file: File | undefined) {
    if (!file || decoding) return;
    setFileMessage(null);
    setFileName(file.name);
    const check = classifyQrFile(file);
    if (!check.ok) {
      setFileMessage({ tone: "error", text: check.error });
      return;
    }
    if (cameraActive) await stopCamera();
    setDecoding(true);
    try {
      const text = await decodeQrFromFile(file, check.kind, fileScanId);
      if (text) {
        setFileMessage({ tone: "success", text: "QR code found. Resolving…" });
        setPhase("found");
        onDetected(text);
      } else {
        setFileMessage({
          tone: "error",
          text: "No QR code found in this file. Try a clearer image or enter the code manually.",
        });
      }
    } catch {
      setFileMessage({
        tone: "error",
        text: "This file could not be read. Try a clearer image or enter the code manually.",
      });
    } finally {
      setDecoding(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const frameLabel =
    phase === "starting"
      ? "Starting camera…"
      : phase === "found"
        ? "Code found"
        : phase === "blocked"
          ? "Camera blocked"
          : "Point the camera at the QR label";

  return (
    <div className="space-y-3">
      {/* Viewer: 16:9, a scan frame with corner brackets, a moving scan line and a dimmed surround. */}
      <div
        className="tw-scan-view relative mx-auto aspect-video w-full max-w-[640px] overflow-hidden border-2 border-[var(--color-ink-rule)] bg-[#0C1A1E]"
        data-phase={phase}
      >
        <div id={containerId} className="absolute inset-0" />
        <div aria-hidden="true" className="tw-scan-frame pointer-events-none absolute left-1/2 top-1/2 aspect-square h-[62%] -translate-x-1/2 -translate-y-1/2">
          <span className="tw-corner tw-tl" />
          <span className="tw-corner tw-tr" />
          <span className="tw-corner tw-bl" />
          <span className="tw-corner tw-br" />
          {phase === "live" && <span className="tw-scan-line" />}
          {phase === "found" && (
            <span className="tw-found absolute inset-0 flex items-center justify-center">
              <CheckCircle2 className="h-12 w-12 text-[#3FD1BF]" />
            </span>
          )}
        </div>
        {phase !== "live" && phase !== "found" && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <span className="inline-flex items-center gap-1.5 bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white">
              {phase === "starting" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {frameLabel}
            </span>
          </div>
        )}
        <span role="status" aria-live="polite" className="sr-only">
          {phase === "live" ? "Camera on. Point it at the QR label." : phase === "found" ? "Code found." : phase === "starting" ? "Starting camera." : ""}
        </span>
      </div>

      {cameraError && (
        <div
          role="alert"
          style={{
            backgroundColor: "var(--tone-warning-bg)",
            borderColor: "var(--tone-warning-border)",
            color: "var(--tone-warning-fg)",
          }}
          className="mx-auto max-w-[640px] border-2 px-3 py-2 text-xs"
        >
          {cameraError}
        </div>
      )}

      <div className="mx-auto grid w-full max-w-[640px] grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => void (cameraActive ? stopCamera() : startCamera())}
          disabled={phase === "starting"}
          className="tw-scan-card flex min-h-[92px] min-w-0 items-center gap-3 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-4 py-3 text-left disabled:opacity-60"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[var(--color-accent)] text-[var(--color-accent)]">
            {cameraActive ? <CameraOff className="h-5 w-5" aria-hidden="true" /> : <Camera className="h-5 w-5" aria-hidden="true" />}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-extrabold text-[var(--color-ink)]">{cameraActive ? "Stop camera" : "Open camera"}</span>
            <span className="block text-[11px] text-[var(--color-muted)]">Scan the label live with this device</span>
          </span>
        </button>

        {/* Upload an image or PDF containing a QR code; decoded locally. */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`tw-scan-card relative flex min-h-[92px] min-w-0 border-2 border-dashed ${
            dragOver ? "border-[var(--color-accent)] bg-[var(--color-paper-2)]" : "border-[var(--color-ink-rule)] bg-[var(--color-paper-3)]"
          }`}
        >
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept="image/*,application/pdf,.pdf"
            className="peer sr-only"
            disabled={decoding}
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
          <label
            htmlFor={fileInputId}
            className={`flex w-full cursor-pointer items-center gap-3 px-4 py-3 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--color-accent)] ${
              decoding ? "pointer-events-none opacity-60" : ""
            }`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[var(--color-accent)] text-[var(--color-accent)]">
              {decoding ? (
                <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <FileUp className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-extrabold text-[var(--color-ink)]">Upload image or PDF</span>
              <span className="block truncate text-[11px] text-[var(--color-muted)]">
                {fileName ? (
                  <>
                    {fileName}
                    {decoding && " (reading…)"}
                  </>
                ) : (
                  "Or drop it here. Read in your browser, max 10 MB."
                )}
              </span>
            </span>
          </label>
        </div>
      </div>
      <div id={fileScanId} className="hidden" aria-hidden="true" />
      <div aria-live="polite" className="empty:hidden">
        {fileMessage && (
          <div
            role={fileMessage.tone === "error" ? "alert" : "status"}
            style={
              fileMessage.tone === "error"
                ? {
                    backgroundColor: "var(--tone-warning-bg)",
                    borderColor: "var(--tone-warning-border)",
                    color: "var(--tone-warning-fg)",
                  }
                : {
                    backgroundColor: "var(--tone-success-bg)",
                    borderColor: "var(--tone-success-border)",
                    color: "var(--tone-success-fg)",
                  }
            }
            className="border-2 px-3 py-2 text-xs"
          >
            {fileMessage.text}
          </div>
        )}
      </div>

      <div aria-hidden="true" className="mx-auto flex max-w-[640px] items-center gap-2 text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted)]">
        <span className="h-px flex-1 bg-[var(--color-rule)]" />
        or paste the token
        <span className="h-px flex-1 bg-[var(--color-rule)]" />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (manualValue.trim()) {
            setManualError(null);
            onDetected(manualValue.trim());
          } else {
            setManualError("Paste the token from the label (it starts with twq_) or type the sample code.");
            document.getElementById(inputId)?.focus();
          }
        }}
        className="mx-auto flex max-w-[640px] flex-col gap-2 sm:flex-row"
      >
        <div className="relative flex-1">
          <QrCode className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--color-muted)]" />
          <label htmlFor={inputId} className="sr-only">
            QR or sample reference code
          </label>
          <input
            id={inputId}
            type="text"
            aria-label="QR or sample reference code"
            value={manualValue}
            onChange={(e) => {
              setManualValue(e.target.value);
              if (manualError) setManualError(null);
            }}
            aria-invalid={manualError ? true : undefined}
            aria-describedby={manualError ? `${inputId}-err` : undefined}
            placeholder={placeholder}
            className={`${INPUT_CLASS} pl-8`}
          />
        </div>
        <Button type="submit">Resolve scan</Button>
      </form>
      {manualError && (
        <p id={`${inputId}-err`} role="alert" className="mx-auto max-w-[640px] text-[11px] font-bold text-[var(--tone-danger-fg)]">
          {manualError}
        </p>
      )}
    </div>
  );
}
