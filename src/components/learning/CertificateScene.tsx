"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui";
import { CertificateSheet, DownloadCertificate } from "@/components/learning/Certificate";
import { SEAL, SHEET, drawSeal, type CertificateData } from "@/components/learning/certificate-art";
import { useT } from "@/lib/i18n";
import { reducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * A certificate has just been earned. Sparks of light gather from all sides,
 * the sheet turns over out of their flash, the seal is stamped on it and
 * confetti goes up.
 *
 * Unlike the daily fire it stays until it is closed: this is the moment to look
 * at the certificate and to take it away. A press or Esc before the end skips
 * to it.
 */

/** 0 light gathers · 1 the sheet turns over · 2 the seal lands · 3 the words */
const STEPS = [1150, 2650, 3150];
const DONE = STEPS.length;

type Mote = { angle: number; from: number; delay: number; size: number; color: string };
type Paper = { x: number; y: number; vx: number; vy: number; turn: number; spin: number; w: number; h: number; color: string };

const GOLDS = ["#ffe9b0", "#ffd166", "#faa21b", "#ffffff"];
const PAPERS = ["#ffd166", "#faa21b", "#4d9bff", "#006bff", "#ffffff", "#f05123"];
const any = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]!;

/** The light gathering at first, and the confetti after the seal. */
function Particles({ step }: { step: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const now = useRef(step);
  now.current = step;

  useEffect(() => {
    const el = ref.current;
    const g = el?.getContext("2d");
    if (!el || !g || reducedMotion()) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    el.width = W * dpr;
    el.height = H * dpr;
    g.scale(dpr, dpr);
    const reach = Math.hypot(W, H) / 2;
    const motes: Mote[] = Array.from({ length: 110 }, () => ({
      angle: Math.random() * Math.PI * 2,
      from: reach * (0.45 + Math.random() * 0.6),
      delay: Math.random() * 0.45,
      size: 1 + Math.random() * 2.4,
      color: any(GOLDS),
    }));
    let papers: Paper[] = [];
    let thrown = false;
    let frame = 0;
    const start = performance.now();
    let last = start;

    const throwPapers = () => {
      thrown = true;
      const each = W < 640 ? 50 : 90;
      for (const side of [-1, 1]) {
        for (let i = 0; i < each; i++) {
          const a = -Math.PI / 2 - side * (0.12 + Math.random() * 0.62);
          const v = (0.55 + Math.random() * 0.75) * Math.min(1150, H * 1.35);
          papers.push({
            x: side < 0 ? W * 0.04 : W * 0.96,
            y: H * 0.96,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v,
            turn: Math.random() * 6,
            spin: (Math.random() - 0.5) * 9,
            w: 5 + Math.random() * 6,
            h: 8 + Math.random() * 8,
            color: any(PAPERS),
          });
        }
      }
    };

    const draw = (t: number) => {
      const dt = Math.min(0.04, (t - last) / 1000);
      last = t;
      g.clearRect(0, 0, W, H);
      const gather = (t - start) / STEPS[0]!;
      if (gather < 1.1 && now.current === 0) {
        for (const m of motes) {
          const k = Math.min(1, Math.max(0, (gather - m.delay) / (1 - m.delay)));
          if (k <= 0 || k >= 1) continue;
          const pull = k * k * k;
          const r = m.from * (1 - pull);
          const a = m.angle + pull * 1.5;
          const x = W / 2 + Math.cos(a) * r;
          const y = H / 2 + Math.sin(a) * r;
          const tail = 10 + pull * 46;
          g.globalAlpha = Math.min(1, k * 3);
          g.strokeStyle = m.color;
          g.lineWidth = m.size;
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(a) * tail, y + Math.sin(a) * tail);
          g.stroke();
        }
      }
      if (now.current >= 2 && !thrown) throwPapers();
      for (const p of papers) {
        p.vy += 900 * dt;
        p.vx *= 1 - 0.9 * dt;
        // paper does not fall like a stone
        if (p.vy > 170) p.vy = 170;
        p.x += (p.vx + Math.sin(t / 420 + p.turn) * 34) * dt;
        p.y += p.vy * dt;
        p.turn += p.spin * dt;
        g.save();
        g.globalAlpha = Math.min(1, Math.max(0, (H + 10 - p.y) / 140));
        g.translate(p.x, p.y);
        g.rotate(p.turn);
        g.scale(1, Math.cos(p.turn * 1.7));
        g.fillStyle = p.color;
        g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        g.restore();
      }
      papers = papers.filter((p) => p.y < H + 20);
      if (thrown && !papers.length) return;
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-10 size-full" />;
}

function Seal() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, 360, 360);
    drawSeal(g, 180, 180, 116);
  }, []);
  // the canvas is wider than the seal, to hold its ribbon
  const size = ((SEAL.r * 360) / 116 / SHEET.w) * 100;
  return (
    <canvas
      ref={ref}
      width={360}
      height={360}
      aria-hidden
      className="animate-seal-stamp absolute"
      style={{
        width: `${size}%`,
        left: `${(SEAL.x / SHEET.w) * 100 - size / 2}%`,
        top: `${(SEAL.y / SHEET.h) * 100 - (size * SHEET.w) / SHEET.h / 2}%`,
      }}
    />
  );
}

export function CertificateScene({ data, onClose }: { data: CertificateData; onClose: () => void }) {
  const { tt } = useT();
  const [step, setStep] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const stepRef = useRef(step);
  stepRef.current = step;

  const leave = () => {
    setLeaving(true);
    window.setTimeout(() => closeRef.current(), reducedMotion() ? 0 : 380);
  };

  useEffect(() => {
    if (reducedMotion()) {
      setStep(DONE);
      return;
    }
    const timers = STEPS.map((at, i) => window.setTimeout(() => setStep((s) => Math.max(s, i + 1)), at));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);

  // Esc belongs to the scene while it is up, not to the test window under it
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (stepRef.current < DONE) setStep(DONE);
      else leave();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      before?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tt("You earned a certificate", "คุณได้รับใบรับรอง")}
      onClick={() => step < DONE && setStep(DONE)}
      className={cn(
        "fixed inset-0 z-[110] grid place-items-center overflow-hidden p-4 transition-opacity duration-[380ms]",
        // like the daily fire: the page stays in sight behind it (owner, 2026-12-17)
        "bg-[radial-gradient(circle_at_50%_46%,rgb(10_42_98/.74),rgb(7_24_58/.56)_55%,rgb(5_15_39/.5))] backdrop-blur-[3px]",
        leaving ? "opacity-0" : "animate-backdrop-in",
      )}
    >
      <Particles step={step} />

      {/* the light the sparks gather into, then the flash it leaves by */}
      {step === 0 ? <span aria-hidden className="animate-cert-orb absolute size-24 rounded-full" /> : null}
      {step >= 1 ? (
        <>
          <span aria-hidden className="animate-cert-rays absolute size-[120vmax] rounded-full" />
          <span aria-hidden className="animate-cert-flash absolute size-[70vmin] rounded-full" />
          <span aria-hidden className="animate-cert-ring absolute size-[46vmin] rounded-full" />
          <span aria-hidden className="animate-cert-ring absolute size-[46vmin] rounded-full [animation-delay:.16s]" />
        </>
      ) : null}

      <div
        className={cn(
          "relative flex w-full max-w-[min(640px,96vh)] flex-col items-center transition-transform duration-[380ms] ease-in",
          leaving && "-translate-y-6 scale-90",
        )}
      >
        <div className="flex min-h-16 flex-col items-center justify-end pb-4 text-center text-white [text-shadow:0_2px_10px_rgb(0_0_0/.5)] sm:pb-6">
          {step >= DONE ? (
            <>
              <p className="animate-fade-up text-2xl font-bold sm:text-3xl">{tt("Congratulations!", "ยินดีด้วย!")}</p>
              <p className="animate-fade-up mt-1 text-sm text-white [animation-delay:.08s]">
                {data.kind === "PATH"
                  ? tt("You finished the whole learning path", "คุณเรียนจบเส้นทางการเรียนรู้ครบทุกขั้นแล้ว")
                  : tt("You passed the course and earned its certificate", "คุณผ่านหลักสูตรนี้และได้รับใบรับรองแล้ว")}
              </p>
            </>
          ) : null}
        </div>

        <div className="w-full [perspective:1600px]" style={{ aspectRatio: `${SHEET.w} / ${SHEET.h}` }}>
          {step >= 1 ? (
            <div className="animate-cert-turn relative size-full [transform-style:preserve-3d]">
              <div
                className={cn(
                  "absolute inset-0 overflow-hidden rounded-lg shadow-[0_30px_80px_rgba(0,0,0,.5)] [backface-visibility:hidden]",
                  step >= 2 && "animate-cert-thud",
                )}
              >
                <CertificateSheet data={data} seal={false} />
                {step >= 2 ? <Seal /> : null}
                {step >= DONE ? <span aria-hidden className="animate-cert-shine absolute inset-y-0 w-1/3" /> : null}
              </div>
              <div className="absolute inset-0 grid place-items-center rounded-lg bg-gradient-to-br from-brand to-[#0b2f66] ring-2 ring-inset ring-[#e0a03a] [backface-visibility:hidden] [transform:rotateY(180deg)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/1moby-logo-white.png" alt="" className="w-1/3 opacity-90" />
              </div>
            </div>
          ) : null}
        </div>

        <div className="relative z-20 mt-5 flex min-h-11 flex-wrap justify-center gap-3 sm:mt-7">
          {step >= DONE ? (
            <>
              <DownloadCertificate data={data} className="animate-fade-up [animation-delay:.15s]" />
              <Button
                autoFocus
                variant="outline"
                className="animate-fade-up [animation-delay:.2s]"
                onClick={(e) => {
                  e.stopPropagation();
                  leave();
                }}
              >
                {tt("Continue", "ไปต่อ")}
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
