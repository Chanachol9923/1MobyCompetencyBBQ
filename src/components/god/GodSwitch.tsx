"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Redo2, Undo2, Wrench, Zap } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { godActAs, godGoTo, godLook, godUsers, type GodUser } from "@/server/god-actions";
import { forgetSeen, godStore, useGodSettings } from "./god-store";

export const HAZARD = "repeating-linear-gradient(-45deg, #ffd400 0 12px, #161616 12px 24px)";

/**
 * One step back or forward in what happened to the person. The page is loaded
 * afresh: what it remembers of its own accord would not match any more.
 */
export async function godMove(by: -1 | 1) {
  const h = await godLook();
  const to = h ? h.cursor + by : -1;
  if (!h || !h.moments[to]) return false;
  const res = await godGoTo(to);
  if (!res.ok) return false;
  forgetSeen();
  window.location.reload();
  return true;
}

/** God mode in the menu: its switch, whose shoes to stand in, undo, and the way to the tools. */
export function GodSwitch({ as, onGo }: { as: string | null; onGo: () => void }) {
  const { tt } = useT();
  const s = useGodSettings();
  const path = usePathname();
  const [users, setUsers] = useState<GodUser[]>([]);
  const [busy, setBusy] = useState(false);
  const [empty, setEmpty] = useState(false);
  useEffect(() => void godUsers().then(setUsers).catch(() => {}), []);

  const become = async (id: string) => {
    setBusy(true);
    const before = users.find((u) => u.id === as)?.isStaff ?? false;
    const after = users.find((u) => u.id === id)?.isStaff ?? false;
    await godActAs(id || null);
    // the same page through other eyes, unless the two have no page in common
    window.location.assign(before === after && !path.startsWith("/team-profile") ? window.location.href : "/");
  };
  const move = async (by: -1 | 1) => {
    setBusy(true);
    if (await godMove(by).catch(() => false)) return;
    setBusy(false);
    setEmpty(true);
    window.setTimeout(() => setEmpty(false), 1600);
  };

  const small = "flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#161616] text-xs font-bold text-[#ffd400] hover:bg-black disabled:opacity-50";
  return (
    <section aria-label="God mode" className="mx-2 mb-2 overflow-hidden rounded-xl text-[#161616] shadow-[0_0_0_2px_#161616]" style={{ background: s.on ? "#ffd400" : "#fff3b0" }}>
      <div aria-hidden className="h-2" style={{ background: HAZARD }} />
      <div className="space-y-2 p-2.5">
        <button type="button" role="switch" aria-checked={s.on} onClick={() => godStore.set({ on: !s.on, panel: !s.on })} className="flex min-h-10 w-full items-center gap-2 text-left">
          <Zap size={20} fill="currentColor" className="shrink-0" />
          <b className="flex-1 text-[15px] leading-none">GOD MODE</b>
          <span className={cn("rounded-md px-2 py-1 text-xs font-black", s.on ? "bg-[#161616] text-[#ffd400]" : "bg-white ring-2 ring-inset ring-[#161616]")}>{s.on ? "ON" : "OFF"}</span>
        </button>
        <label className="block text-[11px] font-bold">
          {tt("See the system as", "ดูระบบในฐานะ")}
          <select
            value={as ?? ""}
            disabled={busy || !users.length}
            onChange={(e) => void become(e.target.value)}
            className="mt-1 h-10 w-full rounded-lg border-2 border-[#161616] bg-white px-2 text-sm font-medium"
          >
            <option value="">Dev</option>
            <optgroup label={tt("Administrators", "ผู้ดูแลระบบ")}>
              {users.filter((u) => !u.isStaff && !/^Dev/.test(u.name)).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </optgroup>
            <optgroup label={tt("Staff", "พนักงาน")}>
              {users.filter((u) => u.isStaff).map((u) => <option key={u.id} value={u.id}>{`${u.name} — ${u.role}`}</option>)}
            </optgroup>
          </select>
        </label>
        {s.on ? (
          <>
            <div className="flex gap-1.5">
              <button type="button" disabled={busy || !as} onClick={() => void move(-1)} className={small}>
                <Undo2 size={15} /> {tt("Undo", "เลิกทำ")}
              </button>
              <button type="button" disabled={busy || !as} onClick={() => void move(1)} className={small}>
                <Redo2 size={15} /> {tt("Redo", "ทำอีกครั้ง")}
              </button>
              <button
                type="button"
                aria-pressed={s.panel}
                onClick={() => {
                  godStore.set({ panel: !s.panel });
                  onGo();
                }}
                className={cn(small, s.panel && "!bg-white !text-[#161616] ring-2 ring-inset ring-[#161616]")}
              >
                <Wrench size={15} /> {tt("Tools", "เครื่องมือ")}
              </button>
            </div>
            <p aria-live="polite" className="sr-only">{empty ? tt("Nothing further that way", "ไม่มีขั้นถัดไปแล้ว") : ""}</p>
            {empty ? <p aria-hidden className="text-center text-[11px] font-bold">{tt("Nothing further that way", "ไม่มีขั้นถัดไปแล้ว")}</p> : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
