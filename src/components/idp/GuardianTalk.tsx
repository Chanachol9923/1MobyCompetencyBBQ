"use client";

import { useEffect, useRef } from "react";
import { Award } from "lucide-react";
import { Modal } from "@/components/ui";
import { categoryDictKey, coverClass, coverPicture, pick } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Keep } from "@/server/plan-world";
import { BIOMES, Emblem, type Biome } from "./biomes";
import { BiomeAir, BiomeScene } from "./BiomeScene";
import { GuardianArt, KeepArt } from "./KeepArt";
import { flagOf } from "./StatusFlag";

type TT = (en: string, th: string) => string;
type Told = "fog" | "held" | "sealed";

/**
 * Why there is nothing to do at a stronghold right now, in the words of the
 * one who keeps that land (owner, 2026-12-17). Each has a voice of its own:
 * the Elder is fond of people, the Golem says little, the Sage is calm. The
 * facts are the same for all three, so nothing is lost in the telling.
 */
const LINES: Record<Biome["id"], Record<Told, (at: string, tt: TT) => string>> = {
  forest: {
    fog: (_, tt) =>
      tt(
        "The mist has not lifted yet, little one. Your supervisor has not scored this competency. Once they do, we will both see whether something waits inside.",
        "หมอกยังไม่จางเลยหลานเอ๋ย หัวหน้าของเจ้ายังไม่ได้ประเมินด้านนี้ ประเมินเมื่อไร เราค่อยมาดูกันว่าข้างในมีอะไรรออยู่",
      ),
    held: (at, tt) =>
      tt(
        `The trees here already know you. You are at the level your role expects (${at}), so this place is yours. Rest, or go and help another land.`,
        `ต้นไม้ที่นี่รู้จักเจ้าดีแล้ว เจ้าถึงระดับที่ตำแหน่งคาดไว้ (${at}) ที่นี่จึงเป็นของเจ้า พักก่อนก็ได้ หรือจะไปลุยที่อื่นต่อก็ตามใจ`,
      ),
    sealed: (at, tt) =>
      tt(
        `You have some growing to do here (${at}), but no path has been cut yet: there is no course for it. The gate opens by itself when one is added. Until then, ask your supervisor how else to practise.`,
        `ด้านนี้เจ้ายังโตได้อีก (${at}) แต่ยังไม่มีใครถางทางไว้ คือยังไม่มีคอร์ส มีเมื่อไรประตูจะเปิดเอง ระหว่างนี้ลองถามหัวหน้าดูว่าฝึกแบบอื่นได้ไหม`,
      ),
  },
  forge: {
    fog: (_, tt) =>
      tt(
        "Smoke. Cannot see. Your supervisor has not scored this one. When they do, smoke clears. Then we know if there is work here.",
        "ควันหนา มองไม่เห็น หัวหน้ายังไม่ได้ประเมินด้านนี้ ประเมินแล้วควันจะจาง ถึงตอนนั้นจะรู้ว่ามีงานให้ทำไหม",
      ),
    held: (at, tt) =>
      tt(
        `Steel is good. You are at the level your role expects (${at}). This forge is yours. No work here for now.`,
        `เหล็กดี แข็งแรงแล้ว เจ้าถึงระดับที่ตำแหน่งคาดไว้ (${at}) เตานี้เป็นของเจ้า ตอนนี้ไม่มีงานให้ทำที่นี่`,
      ),
    sealed: (at, tt) =>
      tt(
        `Steel still soft (${at}). But no hammer: there is no course for this yet. When one comes, the gate opens by itself. For now, ask your supervisor for other practice.`,
        `เหล็กยังไม่แข็งพอ (${at}) แต่ยังไม่มีค้อน คือยังไม่มีคอร์สของด้านนี้ มีเมื่อไรประตูเปิดเอง ตอนนี้ไปถามหัวหน้าเรื่องฝึกแบบอื่นก่อน`,
      ),
  },
  peaks: {
    fog: (_, tt) =>
      tt(
        "Clouds still cover this summit. Your supervisor has not scored this competency. When they have, the sky clears and you will see what there is to climb.",
        "เมฆยังคลุมยอดนี้อยู่ หัวหน้ายังไม่ได้ประเมินด้านนี้ เมื่อประเมินแล้วฟ้าจะเปิด ท่านจะเห็นเองว่ามีอะไรให้ปีนบ้าง",
      ),
    held: (at, tt) =>
      tt(
        `You already stand on this summit, at the level your role expects (${at}). There is nothing left to climb here for now. Enjoy the view.`,
        `ท่านยืนอยู่บนยอดนี้แล้ว ถึงระดับที่ตำแหน่งคาดไว้ (${at}) ตอนนี้ไม่มีอะไรต้องปีนที่นี่อีก ชมวิวให้สบายใจเถิด`,
      ),
    sealed: (at, tt) =>
      tt(
        `There is still some way up (${at}), but no trail yet: no course covers this. The gate opens by itself once there is one. Meanwhile your supervisor may know another way to practise.`,
        `ยังเหลือทางให้ขึ้นอีก (${at}) แต่ยังไม่มีเส้นทาง เพราะยังไม่มีคอร์สของด้านนี้ มีเมื่อไรประตูจะเปิดเอง ระหว่างนี้หัวหน้าอาจแนะวิธีฝึกแบบอื่นให้ได้`,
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
          <div className="relative isolate h-[216px] overflow-hidden text-white" style={{ background: biome.deep }}>
            <div className="absolute inset-0 -z-10">
              <BiomeScene id={biome.id} className="biome-behind" />
              <div className="absolute inset-0" style={{ background: `linear-gradient(to top, ${biome.deep}e6, transparent 62%)` }} />
              <BiomeAir biome={biome} />
            </div>
            <KeepArt
              biome={biome}
              shape={shape}
              open={false}
              flag={flagOf(keep, late)}
              className={cn("keep-cut absolute bottom-3 right-6 w-[150px]", keep.state === "sealed" && "keep-cut-grey", keep.state === "fog" && "keep-cut-mist")}
            />
            <div className="guardian-arrive absolute bottom-1 left-5">
              <GuardianArt id={biome.id} asleep={false} className="animate-guardian w-[190px]" />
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
