"use client";

import { useEffect } from "react";
import { LITE_COOKIE, LITE_DAYS, OLD_LITE_COOKIE } from "@/lib/lite-cookie";

/** Frames longer than this count as a stutter (under 15 frames a second). */
const SLOW_FRAME = 66;
/** One look lasts this long; it is judged only if the window stayed in front and focused. */
const WINDOW = 5000;
/** Three slow looks in a row switch to light, so a heavy moment or two does not
 *  (owner, 2026-12-20: a computer that was not slow got the light look). */
const STRIKES = 3;
/** This many processor threads or more is not a weak computer: a stutter there
 *  is a heavy moment (a page compiling, the window half hidden), never a reason. */
const STRONG_CPU = 8;
/** Stop measuring after this long on a page: what lags shows early. */
const WATCH_FOR = 120_000;

function goLight() {
  document.documentElement.dataset.lite = "";
  document.cookie = `${LITE_COOKIE}=1; path=/; max-age=${LITE_DAYS * 86400}; samesite=lax`;
}

/**
 * A browser that draws without the graphics card (hardware acceleration off,
 * no driver, a remote desktop) names a software renderer.
 */
function drawsInSoftware() {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return true;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}

/**
 * Picks the full or the light look by itself. A computer drawing in software
 * gets light at once; any other is watched for a while, and if the page keeps
 * stuttering it turns light for the rest of the visit and the week after.
 */
export function LiteWatch() {
  useEffect(() => {
    const root = document.documentElement;
    document.cookie = `${OLD_LITE_COOKIE}=; path=/; max-age=0; samesite=lax`;
    if ("lite" in root.dataset) return;
    if (drawsInSoftware()) return goLight();
    // a graphics card and a strong processor: always the full look
    if ((navigator.hardwareConcurrency ?? 0) >= STRONG_CPU) return;

    let raf = 0;
    let last = 0;
    let frames = 0;
    let slow = 0;
    let started = 0;
    let strikes = 0;
    const began = performance.now();
    const reset = (t: number) => {
      frames = 0;
      slow = 0;
      started = t;
      last = t;
    };
    const tick = (t: number) => {
      if (document.visibilityState !== "visible" || !document.hasFocus()) {
        // a hidden tab is not drawn; start over when it comes back
        raf = requestAnimationFrame((n) => (reset(n), (raf = requestAnimationFrame(tick))));
        return;
      }
      if (last) {
        frames++;
        if (t - last > SLOW_FRAME) slow++;
      }
      last = t;
      if (t - started >= WINDOW) {
        // a page standing still draws few frames; only judge a busy one
        const fps = (frames * 1000) / (t - started);
        const stutters = frames >= 20 && (slow / frames > 0.4 || fps < 20);
        strikes = stutters ? strikes + 1 : 0;
        if (strikes >= STRIKES) return goLight();
        reset(t);
      }
      if (t - began > WATCH_FOR) return;
      raf = requestAnimationFrame(tick);
    };
    // the first seconds of a page are heavy everywhere; begin after them
    const wait = window.setTimeout(() => {
      raf = requestAnimationFrame((t) => (reset(t), (raf = requestAnimationFrame(tick))));
    }, 3000);
    return () => {
      window.clearTimeout(wait);
      cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}
