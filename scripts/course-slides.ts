/**
 * The slides of the courses: writes one PDF per chapter from the words in
 * `scripts/slides/*.txt` and attaches it to the chapter as a file to take away.
 * Learners also get them in a row on their whiteboard, to write on.
 *
 *   npx tsx scripts/course-slides.ts                      makes the PDFs only
 *   npx tsx scripts/course-slides.ts --only git-in-practice
 *   npx tsx scripts/course-slides.ts --attach-local       local database, served from /public
 *   node --env-file=.env --env-file=.env.local --import tsx scripts/course-slides.ts --publish
 *                                                         uploads them and attaches them; the key of the store is in .env.local
 *   npx tsx scripts/course-slides.ts --text             only writes down what the slides already there say, for Moby to read
 *
 * Titles come from the database it is pointed at; read which one it prints. A
 * chapter that already has its slides is left alone, so running it again is safe.
 *
 * In the text files: `@course/chapter`, then `> idea | what it means`,
 * `* a situation`, `- how it often goes`, `+ how it goes well`, `? to try`.
 */
import "dotenv/config";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { put } from "@vercel/blob";
import { sslFor } from "../src/lib/db-ssl";

const OUT = "public/slides-local";
const url = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
const host = new URL(url).hostname;
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, ssl: sslFor(url) }) });

type Words = { ideas: [string, string][]; situation: string; before: string[]; after: string[]; tries: string[] };
type Deck = Words & { course: string; chapter: number; of: number; title: string; summary: string; from: string; to: string };

function wordsOf(): Map<string, Words> {
  const all = new Map<string, Words>();
  for (const file of readdirSync("scripts/slides").filter((f) => f.endsWith(".txt"))) {
    let now: Words | null = null;
    for (const line of readFileSync(join("scripts/slides", file), "utf8").split(/\r?\n/)) {
      if (!line.trim()) continue;
      const text = line.slice(1).trim();
      if (line[0] === "@") all.set(text, (now = { ideas: [], situation: "", before: [], after: [], tries: [] }));
      else if (!now) throw new Error(`${file}: a line before any chapter`);
      else if (line[0] === ">") {
        const [idea, ...more] = text.split(" | ");
        now.ideas.push([idea!, more.join(" | ")]);
      } else if (line[0] === "*") now.situation = text;
      else if (line[0] === "-") now.before.push(text);
      else if (line[0] === "+") now.after.push(text);
      else if (line[0] === "?") now.tries.push(text);
      else throw new Error(`${file}: cannot read "${line}"`);
    }
  }
  return all;
}

const safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const rich = (s: string) => safe(s).replace(/`([^`]+)`/g, (_, c: string) => `<code${c.length < 32 ? ' class="one"' : ""}>${c}</code>`);

/** The livelier of the two colours of a cover, dark enough to be read on white. */
function ink(...pair: string[]) {
  const life = (c: string) => {
    const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    return Math.max(...v) - Math.min(...v);
  };
  const hex = pair.sort((a, b) => life(b) - life(a))[0]!;
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  const light = () => [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  while (1.05 / (light() + 0.05) < 4.8) [r, g, b] = [r * 0.94, g * 0.94, b * 0.94];
  return `rgb(${[r, g, b].map(Math.round).join(",")})`;
}

const page = (d: Deck) => `<!doctype html><html lang="th"><meta charset="utf-8"><title>${safe(d.title)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500&family=IBM+Plex+Sans+Thai:wght@500;600;700&family=IBM+Plex+Sans+Thai+Looped:wght@400;500&display=block">
<style>
@page{size:1600px 900px;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact}
body{font:400 27px/1.65 "IBM Plex Sans Thai Looped";color:#1c2433;--c:${ink(d.from, d.to)};--g:linear-gradient(160deg,${d.from},${d.to})}
section{position:relative;width:1600px;height:900px;overflow:hidden;break-after:page;background:#fff;padding:72px 96px 84px 120px;display:flex;flex-direction:column}
section:last-child{break-after:auto}
section::before{content:"";position:absolute;inset:0 auto 0 0;width:24px;background:var(--g)}
h1,h2,h3,.big,.who{font-family:"IBM Plex Sans Thai";font-weight:700;text-wrap:balance}
p{text-wrap:pretty}
h2{font-size:44px;line-height:1.35}
h3{font-size:34px;line-height:1.45}
code{font:500 .86em/1.5 "IBM Plex Mono","IBM Plex Sans Thai";background:#eef1f6;border-radius:6px;padding:.08em .34em;overflow-wrap:anywhere}
code.one{white-space:nowrap}
.foot{position:absolute;left:120px;right:96px;bottom:34px;display:flex;justify-content:space-between;font-size:18px;color:#6b7688}
.cover{padding:0;display:grid;grid-template-columns:1fr 520px}
.cover::before{display:none}
.cover>div{padding:96px 80px 80px 120px;display:flex;flex-direction:column}
.cover h1{font-size:72px;line-height:1.3;margin-top:auto}
.cover p{font-size:32px;line-height:1.6;color:#46506a;margin:26px 0 auto;max-width:24em}
.who{font-weight:600;font-size:26px;color:var(--c)}
.cover aside{background:var(--g);display:grid;place-items:center}
.big{font-size:440px;line-height:1;color:#fff}
.ideas{display:grid;grid-template-columns:930px 1fr;gap:56px;margin-top:36px;flex:1;min-height:0}
ol{list-style:none;display:flex;flex-direction:column;justify-content:space-between;min-height:0}
ol.three{justify-content:flex-start;gap:42px}
li{display:grid;grid-template-columns:62px 1fr}
li b{font:700 34px/1.45 "IBM Plex Sans Thai";color:var(--c)}
li p{font-size:28px;line-height:1.55;color:#3b4558}
.paper{border-radius:14px;background:radial-gradient(#c9d1dd 2px,transparent 2.4px) 12px 12px/34px 34px;border:2px solid #e3e8ef}
.two{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:36px;flex:1}
.two>div{border-radius:18px;padding:36px 40px 40px;background:#f1f3f7}
.two>div+div{background:#fff;box-shadow:inset 0 0 0 4px var(--c)}
.two h3{font-size:28px;color:#5a6578;margin-bottom:16px}
.two>div+div h3{color:var(--c)}
.two p{font-size:35px;line-height:1.6}
.two p+p{margin-top:20px}
.two code{background:rgba(255,255,255,.9)}
.two>div+div code{background:#eef1f6}
.try{display:grid;gap:34px;margin-top:28px;flex:1}
.try>div{display:flex;flex-direction:column;gap:10px}
.try p{font:600 30px/1.5 "IBM Plex Sans Thai"}
.lines{flex:1;display:grid}
.lines i{border-bottom:2px solid #d3dae5}
</style>
<body>
<section class="cover"><div><span class="who">${safe(d.course)}</span><h1>${safe(d.title)}</h1><p>${rich(d.summary)}</p><span class="who" style="color:#6b7688">บทที่ ${d.chapter} จาก ${d.of}</span></div><aside><span class="big">${d.chapter}</span></aside></section>
<section><h2>${safe(d.title)}</h2><div class="ideas"><ol class="${d.ideas.length < 4 ? "three" : ""}">${d.ideas
  .map(([h, t], i) => `<li><b>${i + 1}</b><div><h3>${rich(h)}</h3><p>${rich(t)}</p></div></li>`)
  .join("")}</ol><div class="paper"></div></div><div class="foot"><span>${safe(d.course)}</span><span>2</span></div></section>
<section><h2>${rich(d.situation)}</h2><div class="two"><div><h3>แบบที่พบบ่อย</h3>${d.before.map((t) => `<p>${rich(t)}</p>`).join("")}</div><div><h3>แบบที่ได้ผลกว่า</h3>${d.after
  .map((t) => `<p>${rich(t)}</p>`)
  .join("")}</div></div><div class="foot"><span>${safe(d.course)}</span><span>3</span></div></section>
<section><h2>ลองกับงานของคุณ</h2><div class="try" style="grid-template-rows:repeat(${d.tries.length},1fr)">${d.tries.map((t) => `<div><p>${rich(t)}</p><div class="lines"><i></i><i></i><i></i><i></i></div></div>`).join("")}</div><div class="foot"><span>${safe(d.course)}</span><span>4</span></div></section>
<script>
// what does not fit is said, not cut off
window.spill=async()=>{await document.fonts.ready;return [...document.querySelectorAll("section")].flatMap((s,i)=>{const b=s.getBoundingClientRect().bottom-70;return [...s.querySelectorAll("ol,.two,.try,h1+p")].some(e=>e.getBoundingClientRect().bottom>b||e.scrollHeight>e.clientHeight+2)?[i+1]:[]})}
</script></body></html>`;

/** What each page says, as it is printed there. */
const textOf = (d: Deck) => [
  [d.course, d.title, d.summary, `บทที่ ${d.chapter} จาก ${d.of}`],
  [d.title, ...d.ideas.map(([h, t], i) => `${i + 1}. ${h}\n${t}`)],
  [d.situation, "แบบที่พบบ่อย", ...d.before, "แบบที่ได้ผลกว่า", ...d.after],
  ["ลองกับงานของคุณ", ...d.tries],
].map((lines) => lines.filter(Boolean).join("\n"));

/**
 * The assistant reads a PDF by OCR, minutes for a page at times. These words are
 * known already, so they are kept as read and nothing has to look at the file.
 */
async function keepText(fileUrl: string, d: Deck) {
  if (await db.documentText.findFirst({ where: { fileUrl, status: "READY" }, select: { id: true } })) return 0;
  const pages = textOf(d).map((text, i) => ({ page: i + 1, text, source: "text" }));
  const read = { status: "READY" as const, pageCount: pages.length, cursorPage: pages.length, completedAt: new Date(), error: null, lockedUntil: null };
  await db.documentText.upsert({
    where: { fileUrl },
    create: { fileUrl, ...read, pages: { create: pages } },
    update: { ...read, pages: { deleteMany: {}, create: pages } },
  });
  return 1;
}

/** A browser without a window, spoken to directly: the project needs no extra library for it. */
async function browser() {
  const exe = [
    process.env.CHROME_PATH ?? "",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
  ].find((p) => p && existsSync(p));
  if (!exe) throw new Error("Chrome was not found; set CHROME_PATH");
  const proc = spawn(exe, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${mkdtempSync(join(tmpdir(), "slides-"))}`, "--no-first-run", "about:blank"]);
  const at = await new Promise<string>((ok, bad) => {
    let said = "";
    setTimeout(() => bad(new Error("the browser did not start")), 20000).unref();
    proc.stderr.on("data", (d) => {
      const m = (said += d).match(/DevTools listening on (ws:\S+)/);
      if (m) ok(m[1]!);
    });
  });
  const ws = new WebSocket(at);
  await new Promise((ok) => ws.addEventListener("open", ok, { once: true }));
  const waiting = new Map<number, (m: { result?: never; error?: { message: string } }) => void>();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(String(e.data));
    waiting.get(m.id)?.(m);
  });
  let id = 0;
  let sessionId: string | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const send = (method: string, params: object = {}) =>
    new Promise<any>((ok, bad) => {
      waiting.set(++id, (m) => (m.error ? bad(new Error(m.error.message)) : ok(m.result)));
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  ({ sessionId } = await send("Target.attachToTarget", { targetId, flatten: true }));
  await send("Page.enable");
  return { send, close: () => proc.kill() };
}

async function main() {
  const has = (flag: string) => process.argv.includes(flag);
  const only = has("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
  const local = ["127.0.0.1", "localhost"].includes(host);
  console.log(`Database: ${host}`);
  if (has("--attach-local") && !local) throw new Error("--attach-local is for the local database");
  if (has("--publish") && local) throw new Error("--publish puts files in the real store; the local database uses --attach-local");

  const words = wordsOf();
  const courses = await db.course.findMany({
    where: only ? { slug: only } : undefined,
    orderBy: { slug: "asc" },
    include: { chapters: { orderBy: { sortOrder: "asc" }, include: { files: true } } },
  });
  mkdirSync(OUT, { recursive: true });
  const chrome = has("--text") ? null : await browser();
  let made = 0;
  let kept = 0;
  let attached = 0;
  let read = 0;
  for (const c of courses) {
    const [from, to] = [...(c.cover ?? "").matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0]);
    for (const [n, ch] of c.chapters.entries()) {
      const w = words.get(`${c.slug}/${n + 1}`);
      if (!w) continue;
      const title = ch.titleTh || ch.titleEn;
      const name = `สไลด์บทที่ ${n + 1} ${title.replace(/[\\/:*?"<>|]/g, " ").trim()}.pdf`;
      const deck: Deck = { ...w, course: c.titleTh || c.titleEn, chapter: n + 1, of: c.chapters.length, title, summary: ch.summaryTh || ch.summaryEn || "", from: from ?? "#006bff", to: to ?? "#0061c8" };
      // whoever uploaded slides of their own has already done this
      const there = ch.files.find((f) => f.name.startsWith(`สไลด์บทที่ ${n + 1} `));
      if (there || !chrome) {
        if (there) kept++;
        // ours are known by their address
        if (there && has("--text") && there.url.includes(`/${c.slug}-${n + 1}${local ? ".pdf" : "-slides"}`)) read += await keepText(there.url, deck);
        continue;
      }
      const file = join(OUT, `${c.slug}-${n + 1}.pdf`);
      const html = file.replace(/\.pdf$/, ".html");
      writeFileSync(html, page(deck));
      await chrome.send("Page.navigate", { url: `file:///${resolve(html).replace(/\\/g, "/")}` });
      let spill: number[] | undefined;
      for (let i = 0; i < 60 && !spill; i++) {
        await new Promise((ok) => setTimeout(ok, 120));
        spill = (
          await chrome.send("Runtime.evaluate", {
            expression: `document.readyState==="complete"&&document.title===${JSON.stringify(title)}&&window.spill?window.spill():null`,
            awaitPromise: true,
            returnByValue: true,
          })
        ).result.value;
      }
      if (!spill) throw new Error(`${c.slug}/${n + 1} did not load`);
      if (spill.length) console.log(`  too full, page ${spill.join()}: ${c.slug}/${n + 1}`);
      const { data } = await chrome.send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true });
      writeFileSync(file, Buffer.from(data, "base64"));
      made++;

      let address: string | null = null;
      if (has("--attach-local")) address = `http://localhost:3100/slides-local/${c.slug}-${n + 1}.pdf`;
      if (has("--publish")) {
        const stored = await put(`learning/files/${c.slug}-${n + 1}-slides.pdf`, readFileSync(file), {
          access: "public",
          addRandomSuffix: true,
          contentType: "application/pdf",
        });
        address = stored.url;
      }
      if (!address) continue;
      await db.chapterFile.create({ data: { chapterId: ch.id, name, url: address, bytes: statSync(file).size, sortOrder: ch.files.length } });
      await keepText(address, deck);
      attached++;
    }
  }
  chrome?.close();
  console.log(`${made} made in ${OUT}, ${attached} attached, ${kept} already had theirs, the words of ${read} written down`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect().then(() => process.exit()));
