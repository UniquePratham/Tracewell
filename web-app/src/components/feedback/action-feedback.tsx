"use client";

/**
 * One shared feedback pattern for every button that calls the API, with no
 * per-page code. When a request to /api starts within a moment of a button
 * press, that button shows a pending state (spinner, aria-busy, disabled) until
 * the response arrives; then a toast says what happened: a success line for a
 * change, or a plain-language error from the shared helper. Background requests
 * (polling, page loads) stay silent. Server rules and permissions are untouched:
 * this only watches responses in the browser.
 */
import React, { useEffect, useRef, useState } from "react";
import { friendlyError, NETWORK_ERROR } from "@/lib/friendly-error";

type Toast = { id: number; tone: "ok" | "err"; text: string };

const WINDOW_MS = 2000;
const SILENT = [/^\/api\/auth\/(logout|me)\b/, /^\/api\/session\b/];

function labelOf(btn: HTMLElement): string {
  const raw = (btn.getAttribute("aria-label") || btn.textContent || "").replace(/\s+/g, " ").trim();
  return raw.length > 60 ? raw.slice(0, 57) + "…" : raw;
}

export function ActionFeedback() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  useEffect(() => {
    let last: { btn: HTMLButtonElement; at: number } | null = null;
    const remember = (e: Event) => {
      const btn = (e.target as Element | null)?.closest?.("button");
      if (btn instanceof HTMLButtonElement && !btn.disabled) last = { btn, at: performance.now() };
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const el = document.activeElement;
      if (el instanceof HTMLButtonElement) last = { btn: el, at: performance.now() };
      else if (e.key === "Enter" && el instanceof HTMLInputElement && el.form) {
        const submit = el.form.querySelector<HTMLButtonElement>('button[type="submit"], button:not([type])');
        if (submit) last = { btn: submit, at: performance.now() };
      }
    };
    document.addEventListener("click", remember, true);
    document.addEventListener("submit", remember, true);
    document.addEventListener("keydown", onKey, true);

    const push = (tone: Toast["tone"], text: string) => {
      const id = ++seq.current;
      setToasts((t) => [...t.slice(-2), { id, tone, text }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "err" ? 6500 : 4000);
    };

    const original = window.fetch;
    const wrapped: typeof window.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
      let path = url;
      try {
        path = new URL(url, window.location.href).pathname;
      } catch {}
      const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
      const fromClick = last && performance.now() - last.at < WINDOW_MS ? last.btn : null;
      if (!path.startsWith("/api/") || SILENT.some((r) => r.test(path)) || !fromClick) {
        return original(input, init);
      }
      last = null;
      const btn = fromClick;
      const wasDisabled = btn.disabled;
      btn.setAttribute("aria-busy", "true");
      btn.dataset.busy = "true";
      btn.disabled = true;
      const label = labelOf(btn);
      const restore = () => {
        btn.removeAttribute("aria-busy");
        delete btn.dataset.busy;
        btn.disabled = wasDisabled;
      };
      try {
        const res = await original(input, init);
        restore();
        if (!res.ok) {
          let body: { error?: unknown; rule?: { howToResolve?: string } } = {};
          try {
            body = await res.clone().json();
          } catch {}
          const text = body.rule?.howToResolve
            ? `Blocked: ${friendlyError(res.status, body.error)} ${body.rule.howToResolve}`
            : friendlyError(res.status, body.error);
          push("err", text);
        } else if (method !== "GET" && !path.startsWith("/api/auth/login")) {
          push("ok", label ? `Done: ${label}` : "Done");
        }
        return res;
      } catch (e) {
        restore();
        if (!(e instanceof Error && e.name === "AbortError")) push("err", NETWORK_ERROR);
        throw e;
      }
    };
    window.fetch = wrapped;
    return () => {
      if (window.fetch === wrapped) window.fetch = original;
      document.removeEventListener("click", remember, true);
      document.removeEventListener("submit", remember, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, []);
// return for the feedback to be implemented in src
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
      <div role="status" aria-live="polite" className="contents">
        {toasts
          .filter((t) => t.tone === "ok")
          .map((t) => (
            <div key={t.id} className="tw-toast tw-toast-ok pointer-events-auto">
              {t.text}
            </div>
          ))}
      </div>
      <div role="alert" aria-live="assertive" className="contents">
        {toasts
          .filter((t) => t.tone === "err")
          .map((t) => (
            <div key={t.id} className="tw-toast tw-toast-err pointer-events-auto">
              {t.text}
            </div>
          ))}
      </div>
    </div>
  );
}
