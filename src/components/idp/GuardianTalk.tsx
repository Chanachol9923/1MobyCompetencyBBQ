"use client";

import { useEffect, useRef } from "react";
import { Award } from "lucide-react";
import { Modal } from "@/components/ui";
import { categoryDictKey, coverClass, coverPicture, pick } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Keep } from "@/server/plan-world";
import { BIOMES, Emblem, type Biome } from "./biomes";
import { Moby } from "@/components/learning/Moby";
import { BiomeScene } from "./BiomeScene";
import { KeepArt } from "./KeepArt";
import { flagOf } from "./StatusFlag";

type TT = (en: string, th: string) => string;
type Told = "fog" | "held" | "sealed";

/**
 * Why there is nothing to do at a landmark right now, in the words of the guide
 * of that island (owner, 2026-12-17; plain and friendly since 2026-12-18). The
 * facts are the same on every island; only the picture of the place changes.
 */
const LINES: Record<Biome["id"], Record<Told, (at: string, tt: TT) => string>> = {
  forest: {
    fog: (_, tt) =>
      tt(
        "The trail is still covered in mist. Your supervisor has not scored this competency yet. Once they do, we will see whether there is a walk to take here.",
        "เส้นทางนี้ยังมีหมอกคลุมอยู่ หัวหน้ายังไม่ได้ประเมินสมรรถนะนี้ ประเมินเมื่อไร เราจะรู้ว่ามีเส้นทางให้เดินที่นี่ไหม",
      ),
    held: (at, tt) =>
      tt(
        `You already know this part of the forest. You are at the level your role expects (${at}), so there is nothing to walk here for now.`,
        `คุณรู้จักป่าส่วนนี้ดีแล้ว ถึงระดับที่ตำแหน่งคาดไว้ (${at}) ตอนนี้จึงไม่มีเส้นทางให้เดินที่นี่`,
      ),
    sealed: (at, tt) =>
      tt(
        `There is room to grow here (${at}), but no trail has been laid yet: there is no course for it. It opens by itself when one is added. Until then, ask your supervisor how else to practise.`,
        `ด้านนี้ยังพัฒนาได้อีก (${at}) แต่ยังไม่มีเส้นทาง เพราะยังไม่มีคอร์ส มีเมื่อไรจะเปิดให้เอง ระหว่างนี้ลองถามหัวหน้าว่าฝึกแบบอื่นได้ไหม`,
      ),
  },
  forge: {
    fog: (_, tt) =>
      tt(
        "This part of the ice is still under snow. Your supervisor has not scored this competency. Once they do, we will know whether there is a trail here.",
        "ตรงนี้ยังมีหิมะปกคลุมอยู่ หัวหน้ายังไม่ได้ประเมินสมรรถนะนี้ ประเมินแล้วจะรู้ว่ามีเส้นทางให้เดินไหม",
      ),
    held: (at, tt) =>
      tt(
        `You know your way across this ice. You are at the level your role expects (${at}), so there is no trail to walk here for now.`,
        `คุณรู้ทางบนน้ำแข็งตรงนี้ดีแล้ว ถึงระดับที่ตำแหน่งคาดไว้ (${at}) ตอนนี้จึงไม่มีเส้นทางให้เดินที่นี่`,
      ),
    sealed: (at, tt) =>
      tt(
        `There is room to grow here (${at}), but no trail is cut through the ice yet: there is no course for it. It opens by itself when one is added. Until then, ask your supervisor how else to practise.`,
        `ด้านนี้ยังพัฒนาได้อีก (${at}) แต่ยังไม่มีทางผ่านน้ำแข็ง เพราะยังไม่มีคอร์ส มีเมื่อไรจะเปิดให้เอง ระหว่างนี้ลองถามหัวหน้าว่าฝึกแบบอื่นได้ไหม`,
      ),
  },
  peaks: {
    fog: (_, tt) =>
      tt(
        "A sandstorm still hides this place. Your supervisor has not scored this competency. When they have, the sand settles and you will see the way across.",
        "พายุทรายยังบังที่นี่อยู่ หัวหน้ายังไม่ได้ประเมินสมรรถนะนี้ ประเมินแล้วทรายจะสงบ แล้วจะเห็นทางเดินข้าม",
      ),
    held: (at, tt) =>
      tt(
        `You have already reached this place, at the level your role expects (${at}). There is no way to walk here for now. Rest in the shade.`,
        `คุณมาถึงที่นี่แล้ว ถึงระดับที่ตำแหน่งคาดไว้ (${at}) ตอนนี้ไม่มีทางให้เดินที่นี่ พักในร่มเงาได้เลย`,
      ),
    sealed: (at, tt) =>
      tt(
        `There is still some way to go (${at}), but no trail across the sand yet: no course covers this. It opens by itself once there is one. Meanwhile your supervisor may know another way to practise.`,
        `ยังไปต่อได้อีก (${at}) แต่ยังไม่มีเส้นทางข้ามทะเลทราย เพราะยังไม่มีคอร์ส มีเมื่อไรจะเปิดให้เอง ระหว่างนี้หัวหน้าอาจแนะวิธีฝึกแบบอื่นได้`,
      ),
  },
};

export const guardianLine = (k: Keep, tt: TT) =>
  k.state === "fog" || k.state === "held" || k.state === "sealed" ? LINES[BIOMES[k.group].id][k.state](`${k.manager}/${k.expected}`, tt) : null;

/** What was learned for a competency: every course finished. */
export function Learned({ courses, biome, most = 4 }: { courses: Keep["learned"]; biome: Biome; most?: number }) {
  const { tt, lang } = useT();
  const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", year: "2-digit" });
  return (
    <ul className="space-y-2.5">
      {courses.slice(0, most).map((c) => (
        <li key={c.id} className="flex items-center gap-3">
          <span className={cn("relative aspect-video w-16 shrink-0 rounded-lg bg-gradient-to-br", coverClass(c.cover))} style={coverPicture(c.cover)}>
            <i className="absolute -left-1.5 -top-1.5 grid size-5 place-items-center rounded-full border-2 border-white bg-[#00a815] text-white">
              <Award size={11} strokeWidth={3} />
            </i>
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-sm font-medium leading-snug">{pick(lang, c.titleEn, c.titleTh)}</span>
            <span className="block text-[11px] text-muted">
              {c.level ? `${tt(`Level ${c.level}`, `ระดับ ${c.level}`)} · ` : ""}
              {tt(`finished ${day(c.on)}`, `เรียนจบ ${day(c.on)}`)}
            </span>
          </span>
        </li>
      ))}
      {courses.length > most ? (
        <li className="text-xs" style={{ color: biome.main }}>
          {tt(`and ${courses.length - most} more`, `และอีก ${courses.length - most} คอร์ส`)}
        </li>
      ) : null}
    </ul>
  );
}

/**
 * The keeper of a land telling about one of its strongholds. It stands in its
 * own land, with the place it speaks of beside it.
 */
export function GuardianTalk({ keep, shape, late, onClose }: { keep: Keep | null; shape: number; late: boolean; onClose: () => void }) {
  const { t, tt, lang } = useT();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!keep) return;
    const id = window.setTimeout(() => button.current?.focus({ preventScroll: true }), 60);
    return () => window.clearTimeout(id);
  }, [keep]);
  const biome = keep ? BIOMES[keep.group] : null;
  const name = keep ? pick(lang, keep.nameEn, keep.nameTh) : "";

  return (
    <Modal
      open={keep !== null}
      onClose={onClose}
      width="max-w-lg"
      title={name}
      hero={
        keep && biome ? (
          <div className="relative isolate h-[216px] overflow-hidden">
            <div className="absolute inset-0 -z-10">
              <BiomeScene id={biome.id} />
            </div>
            <KeepArt
              biome={biome}
              shape={shape}
              open={false}
              flag={flagOf(keep, late)}
              className={cn("keep-cut absolute bottom-3 right-6 w-[150px]", keep.state === "sealed" && "keep-cut-grey", keep.state === "fog" && "keep-cut-mist")}
            />
            <div className="guardian-arrive absolute bottom-3 left-8">
              <Moby land={biome.id} mood="talk" className="w-[130px] drop-shadow-[0_8px_12px_rgb(0_0_0/.2)]" />
            </div>
          </div>
        ) : null
      }
    >
      {keep && biome ? (
        <div className="pt-1">
          <div className="bubble-in relative rounded-2xl border-2 bg-white px-5 pb-4 pt-5 shadow-[0_10px_26px_rgb(16_24_40/.16)]" style={{ borderColor: biome.main }}>
            <i aria-hidden className="absolute -top-[9px] left-[76px] size-4 rotate-45 border-l-2 border-t-2 bg-white" style={{ borderColor: biome.main }} />
            <p className="absolute -top-3.5 left-28 flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: biome.main }}>
              <Emblem id={biome.id} size={13} />
              {pick(lang, biome.guardianEn, biome.guardianTh)}
            </p>
            <p className="text-lg font-bold leading-snug text-ink">{name}</p>
            <p className="text-xs text-muted">
              {t(categoryDictKey(keep.group))} · {pick(lang, biome.nameEn, biome.nameTh)}
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-ink">{guardianLine(keep, tt)}</p>
          </div>
          {keep.learned.length ? (
            <div className="mt-5">
              <p className="mb-3 text-sm font-bold text-ink">{tt("What you have learned here", "สิ่งที่คุณเรียนจบแล้วในด้านนี้")}</p>
              <Learned courses={keep.learned} biome={biome} most={6} />
            </div>
          ) : null}
          <button
            ref={button}
            type="button"
            onClick={onClose}
            className="mt-5 min-h-12 w-full rounded-xl px-5 text-base font-bold text-white transition-transform active:translate-y-0.5"
            style={{ background: biome.main, boxShadow: `0 4px 0 ${biome.edge}` }}
          >
            {tt("Got it", "เข้าใจแล้ว")}
          </button>
        </div>
      ) : null}
    </Modal>
  );
}
