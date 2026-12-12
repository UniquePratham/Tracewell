"use client";

import React, { useEffect, useRef, useState } from "react";
import Script from "next/script";

declare global {
  interface Window {
    HL?: {
      Cam: (azDeg: number, k: number, S: number) => unknown;
      clamp: (v: number, a: number, b: number) => number;
      facing: (C: unknown) => (q: { nu: number; nv: number }) => boolean;
      fillet: (pts: number[][], radii: number[]) => number[][];
      fit: (C: unknown, pts: number[][], cx: number, cy: number) => void;
      hull: (pts: number[][]) => number[][];
      open: (pts: number[][]) => string;
      poly: (pts: number[][]) => string;
      proj: (C: unknown) => (x: number, y: number, z: number) => number[];
      rad: (deg: number) => number;
      ringAt: (P: unknown, ring: unknown, z: number) => number[][];
      rrect: (u0: number, v0: number, u1: number, v1: number, r: number, n?: number) => unknown[];
      run: (ring: unknown[], keep: (q: { nu: number; nv: number }) => boolean) => unknown[];
      seg: (a: number[], b: number[]) => string;
      tdone: (tw: unknown, now: number) => boolean;
      tset: (tw: unknown, to: number, now: number, delay?: number) => void;
      tval: (tw: unknown, now: number) => number;
      tween: (v: number, dur?: number) => unknown;
      disposer: () => { add: (fn: () => void) => void; dispose: () => void };
      mk: (tag: string, attrs: Record<string, string | number>, parent: Element) => Element;
      place: (el: Element, pt: number[]) => void;
      pointer: (stage: Element, handlers: { move?: (p: number[]) => void; leave?: () => void }) => () => void;
      reflect: (svg: Element, parent: Element, P: unknown, front: unknown, ring: unknown, z0: number, depth: number) => void;
      register: (stage: Element, tick: (dt: number, now: number) => boolean) => { wake: () => void; unregister: () => void };
      inject: (root: Document) => void;
      tour: (stage: Element, stops: Array<number[] | null>, onStop?: (i: number) => void) => { stop: () => void };
    };
  }
}

const STAGE_LABELS = [
  "01 collect",
  "02 seal",
  "03 dispatch",
  "04 handover",
  "05 lab test",
  "06 sethu proof",
];

export function HairlineCustodyFigure() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const tourRef = useRef<{ stop: () => void } | null>(null);
  // Set by the drawing effect: highlights cassette a (-1 = rest).
  const activateRef = useRef<((a: number) => void) | null>(null);
  const [kernelReady, setKernelReady] = useState(false);
  const [readOut, setReadOut] = useState("rest");
  const [tourPlaying, setTourPlaying] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.HL) {
      setKernelReady(true);
    }
  }, []);

  useEffect(() => {
    if (!kernelReady || !stageRef.current || !window.HL) return;
    const HL = window.HL;
    const stage = stageRef.current;

    HL.inject(document);
    stage.setAttribute("data-hairline", "custody-rack");
    stage.setAttribute("role", "img");
    stage.setAttribute(
      "aria-label",
      "Interactive isometric custody tray holding six sealed sample cassettes."
    );

    const svg = HL.mk(
      "svg",
      { viewBox: "0 0 400 320", "aria-hidden": "true" },
      stage
    );

    const N = 6;
    const W = 82;
    const H = 52;
    const G = 16;
    const TW = 22;
    const TH = 7;
    const TABS = [6, 30, 54];
    const TK = 1.4;
    const REST = -12;
    const BACK = -22;
    const FWD = 18;
    const LIFT = 15;
    const X0 = -5;
    const X1 = W + 5;
    const Y0 = -9;
    const Y1 = (N - 1) * G + 9;
    const WH = 20;
    const WR = 6;
    const WT = 2.4;

    const LR = (pts: number[][]) =>
      pts[0][0] <= pts[pts.length - 1][0] ? pts : pts.slice().reverse();

    const bag = HL.disposer();
    const C = HL.Cam(45, 0.5, 1.66);
    HL.fit(
      C,
      [
        [X0, Y0, 0],
        [X1, Y1, -8],
        [X1, Y0, 0],
        [X0, Y1, 0],
        [X0, Y0, H + TH],
        [X1, Y0, H + TH + LIFT],
      ],
      200,
      166
    );
    const P = HL.proj(C);
    const front = HL.facing(C);
    const outer = HL.rrect(X0, Y0, X1, Y1, WR, 6);
    const inner = HL.rrect(X0 + WT, Y0 + WT, X1 - WT, Y1 - WT, WR - WT, 6);

    const far: Array<[string, string]> = [
      [HL.poly(HL.hull(HL.ringAt(P, outer, 0).concat(HL.ringAt(P, outer, WH)))), "sil"],
      [HL.poly(HL.ringAt(P, inner, WH)), "nf"],
      [HL.open(HL.ringAt(P, HL.run(inner, (q) => !front(q)), 2.5)), "nf lo"],
    ];

    const iF = LR(HL.ringAt(P, HL.run(inner, front), WH));
    const oT = LR(HL.ringAt(P, HL.run(outer, front), WH));
    const oB = LR(HL.ringAt(P, HL.run(outer, front), 0));
    const hx = (X0 + X1) / 2;
    const onFront = (ring: Array<{ u: number; v: number }>) =>
      ring.map((q) => P(q.u, Y1, q.v));

    const near: Array<[string, string]> = [
      [HL.poly([...iF, oT[oT.length - 1], ...oB.slice().reverse(), oT[0]]), "fo"],
      [HL.open(oT), "nf lo"],
      [HL.open(iF), "nf"],
      [HL.open([oT[0], ...oB, oT[oT.length - 1]]), "nf sil"],
      [HL.poly(onFront(HL.rrect(hx - 11, 6.5, hx + 11, 12.5, 3, 5) as Array<{ u: number; v: number }>)), "nf"],
    ];

    const g = HL.mk("g", {}, svg);
    HL.reflect(svg, g, P, front, outer, 0, 14);
    for (const [d, cls] of far) HL.mk("path", { d, class: cls }, g);

    const cards: Array<{
      n: number;
      t0: number;
      shape: number[][];
      back: Element;
      face: Element;
      head: Element;
      rules: Element;
      punch: Element[];
      a: unknown;
      z: unknown;
    }> = [];

    for (let i = 0; i < N; i++) {
      const n = N - i;
      const t0 = TABS[(N - 1 - i) % 3];
      const shape = HL.fillet(
        [
          [0, 0],
          [W, 0],
          [W, H],
          [t0 + TW, H],
          [t0 + TW, H + TH],
          [t0, H + TH],
          [t0, H],
          [0, H],
        ],
        [1, 1, 3.2, 1.8, 2.4, 2.4, 1.8, 3.2]
      );
      const grp = HL.mk("g", {}, g);
      const back = HL.mk("path", { class: "lo" }, grp);
      const face = HL.mk("path", { class: "sil" }, grp);
      const head = HL.mk("path", { class: "nf" }, grp);
      const rules = HL.mk("path", { class: "nf lo" }, grp);
      const punch: Element[] = [];
      for (let k = 0; k < 6; k++) {
        punch.push(
          HL.mk(
            "circle",
            { r: 1.05, class: "dot " + (k === n - 1 ? "m" : "off") },
            grp
          )
        );
      }
      cards.push({
        n,
        t0,
        shape,
        back,
        face,
        head,
        rules,
        punch,
        a: HL.tween(REST),
        z: HL.tween(0),
      });
    }

    for (const [d, cls] of near) HL.mk("path", { d, class: cls }, g);

    const top = (i: number) =>
      P(W / 2, i * G + H * Math.sin(HL.rad(REST)), H * Math.cos(HL.rad(REST)));
    const c0 = top(0);
    const c1 = top(1);
    const dv = [c1[0] - c0[0], c1[1] - c0[1]];
    const px0 = P(0, 0, 0);
    const px1 = P(1, 0, 0);
    const ex = [px1[0] - px0[0], px1[1] - px0[1]];
    const HALF = W / 2 + 6;
    const det = dv[0] * ex[1] - dv[1] * ex[0];

    function hit([x, y]: number[]) {
      const qx = x - c0[0];
      const qy = y - c0[1];
      const s = (qx * ex[1] - qy * ex[0]) / det;
      const r = (dv[0] * qy - dv[1] * qx) / det;
      if (Math.abs(r) > HALF || s < -0.5 || s > N + 0.5) return -1;
      return HL.clamp(Math.round(s), 0, N - 1);
    }

    function pose(i: number, t0: number, shape: number[][], th: number, lift: number) {
      const yb = i * G;
      const s = Math.sin(HL.rad(th));
      const c = Math.cos(HL.rad(th));
      const w = (u: number, v: number) => P(u, yb + v * s, v * c + lift);
      const wb = (u: number, v: number) =>
        P(u, yb + v * s - TK * c, v * c + TK * s + lift);
      const punch: number[][] = [];
      for (let k = 0; k < 6; k++) {
        punch.push(
          w(
            t0 + TW / 2 + ((k % 3) - 1) * 4.2,
            H + TH / 2 + (0.5 - Math.floor(k / 3)) * 2.8
          )
        );
      }
      return {
        back: HL.poly(shape.map((p) => wb(p[0], p[1]))),
        face: HL.poly(shape.map((p) => w(p[0], p[1]))),
        head: HL.seg(w(6, H - 11), w(W - 6, H - 11)),
        rules: [H - 18, H - 25, H - 32, H - 39]
          .map((v) => HL.seg(w(6, v), w(W - 6, v)))
          .join(""),
        punch,
      };
    }

    function draw(i: number, th: number, lift: number) {
      const cd = cards[i];
      const q = pose(i, cd.t0, cd.shape, th, lift);
      cd.back.setAttribute("d", q.back);
      cd.face.setAttribute("d", q.face);
      cd.head.setAttribute("d", q.head);
      cd.rules.setAttribute("d", q.rules);
      cd.punch.forEach((el, k) => HL.place(el, q.punch[k]));
    }

    const B = HL.register(stage, (_dt, now) => {
      let moving = false;
      cards.forEach((cd, i) => {
        draw(i, HL.tval(cd.a, now), HL.tval(cd.z, now));
        if (!HL.tdone(cd.a, now) || !HL.tdone(cd.z, now)) moving = true;
      });
      return moving;
    });
    bag.add(B.unregister);

    let act = -1;
    function setActive(a: number) {
      if (a === act) return;
      const now = performance.now();
      const from = a >= 0 ? a : act;
      act = a;
      cards.forEach((cd, i) => {
        const delay = Math.abs(i - from) * 45;
        const th = a < 0 ? REST : i < a ? BACK : i > a ? FWD : 0;
        HL.tset(cd.a, th, now, delay);
        HL.tset(cd.z, a === i ? LIFT : 0, now, delay);
        cd.face.classList.toggle("hi", i === a);
        cd.head.classList.toggle("hi", i === a);
        cd.punch[cd.n - 1].classList.toggle("m", i !== a);
      });
      setReadOut(a < 0 ? "rest" : STAGE_LABELS[N - 1 - a] ?? "rest");
      B.wake();
    }

    activateRef.current = setActive;
    bag.add(() => {
      activateRef.current = null;
    });
    // A real pointer takes over from the tour.
    const takeOver = () => {
      if (tourRef.current) {
        tourRef.current.stop();
        tourRef.current = null;
        setTourPlaying(false);
      }
    };
    bag.add(
      HL.pointer(stage, {
        move: (p) => {
          takeOver();
          setActive(hit(p));
        },
        leave: () => {
          if (!tourRef.current) setActive(-1);
        },
      })
    );
    bag.add(() => svg.replaceChildren());
    bag.add(() => {
      if (tourRef.current) {
        tourRef.current.stop();
        tourRef.current = null;
      }
    });

    return () => bag.dispose();
  }, [kernelReady]);

  function toggleTour() {
    if (tourPlaying && tourRef.current) {
      tourRef.current.stop();
      tourRef.current = null;
      setTourPlaying(false);
      activateRef.current?.(-1);
      return;
    }
    const activate = activateRef.current;
    if (!activate) return;
    // Cassette N-1 is stage 01, so walk them from the last index down to 0, then rest.
    const order = [5, 4, 3, 2, 1, 0, -1];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dwell = reduce ? 2200 : 1500;
    let step = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const next = () => {
      const a = order[step++];
      activateRef.current?.(a);
      if (a === -1 || step >= order.length) {
        tourRef.current = null;
        setTourPlaying(false);
        return;
      }
      timer = setTimeout(next, dwell);
    };
    tourRef.current = {
      stop: () => clearTimeout(timer),
    };
    setTourPlaying(true);
    next();
  }

  return (
    <div className="border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)]">
      <Script
        src="/hairline-kernel.js"
        strategy="afterInteractive"
        onLoad={() => setKernelReady(true)}
      />
      <div className="flex items-center justify-between border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] px-3 py-2 text-xs">
        <span className="font-bold text-[var(--color-ink)]">
          custody-rack (interactive)
        </span>
        <div className="flex items-center gap-3">
          <output className="font-mono text-xs text-[var(--color-accent)]">
            {readOut}
          </output>
          <button
            type="button"
            onClick={toggleTour}
            aria-pressed={tourPlaying}
            className="wayfind-btn border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)]"
          >
            {tourPlaying ? "Stop tour" : "Play tour"}
          </button>
        </div>
      </div>
      <div ref={stageRef} className="w-full" />
      <div className="border-t border-[var(--color-rule)] px-3 py-2 text-[11px] text-[var(--color-muted)]">
        Move pointer across the isometric custody cassettes to inspect stages 01–06.
      </div>
    </div>
  );
}
