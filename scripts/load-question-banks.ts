/**
 * Fills the pre/post-test banks from `data-private/question-bank.json`.
 *
 * That file holds the answers and the repository is public, so it is not in
 * git. Only a course whose bank is still EMPTY is filled: nothing written on
 * the site is ever replaced, and running it twice changes nothing.
 *
 *   npx tsx scripts/load-question-banks.ts           shows what it would do
 *   npx tsx scripts/load-question-banks.ts --write   does it
 *
 * Read which database it prints before using --write.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { sslFor } from "../src/lib/db-ssl";

type Bank = Record<
  string,
  {
    stemEn: string;
    stemTh: string;
    options: { en: string; th: string }[];
    answerIndex: number;
    explainEn: string;
    explainTh: string;
  }[]
>;

const url = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, ssl: sslFor(url) }) });

async function main() {
  const write = process.argv.includes("--write");
  const bank = JSON.parse(readFileSync("data-private/question-bank.json", "utf8")) as Bank;
  console.log(`Database: ${new URL(url).hostname} (${write ? "writing" : "dry run"})`);

  const courses = await db.course.findMany({
    orderBy: { slug: "asc" },
    select: { id: true, slug: true, _count: { select: { questions: true } } },
  });
  let filled = 0;
  let questions = 0;
  for (const c of courses) {
    const rows = bank[c.slug];
    if (!rows) {
      console.log(`  no questions written   ${c.slug}`);
      continue;
    }
    if (c._count.questions) {
      console.log(`  kept, has ${String(c._count.questions).padEnd(2)} already  ${c.slug}`);
      continue;
    }
    if (write) {
      await db.courseQuestion.createMany({
        data: rows.map((q, i) => ({ courseId: c.id, sortOrder: i, ...q })),
      });
    }
    filled++;
    questions += rows.length;
  }
  console.log(`${write ? "Filled" : "Would fill"} ${filled} courses with ${questions} questions.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
