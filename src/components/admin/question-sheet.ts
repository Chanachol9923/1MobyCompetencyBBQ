import type { BankQuestion } from "@/server/course-questions-admin";

/**
 * A question bank as an Excel sheet: one question per row, Thai and English
 * side by side. The downloaded file and the uploaded one have the same columns,
 * so a bank can be taken out, worked on and brought straight back.
 */

const LETTERS = ["A", "B", "C", "D", "E", "F"];
/** the sheet always has four options, or more when a question has more */
const columnsFor = (options: number) => [
  "Question (TH)",
  "Question (EN)",
  ...LETTERS.slice(0, options).flatMap((l) => [`${l} (TH)`, `${l} (EN)`]),
  "Correct",
  "Why (TH)",
  "Why (EN)",
];

export async function downloadQuestionSheet(name: string, questions: BankQuestion[]) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const options = Math.max(4, ...questions.map((q) => q.options.length));
  const header = columnsFor(options);
  const rows = questions.map((q) => [
    q.stemTh,
    q.stemEn,
    ...LETTERS.slice(0, options).flatMap((_, i) => [q.options[i]?.th ?? "", q.options[i]?.en ?? ""]),
    LETTERS[q.answerIndex] ?? "A",
    q.explainTh,
    q.explainEn,
  ]);
  await writeXlsxFile(
    [
      header.map((value) => ({ value, fontWeight: "bold" as const })),
      ...rows.map((r) => r.map((value) => ({ value, type: String, wrap: true }))),
    ],
    {
      sheet: "Questions",
      columns: header.map((h) => ({
        width: h.startsWith("Question") || h.startsWith("Why") ? 44 : h === "Correct" ? 10 : 28,
      })),
      stickyRowsCount: 1,
    },
  ).toFile(`${name}.xlsx`);
}

/**
 * Reads a sheet back. Columns are found by their names, so their order does not
 * matter and either language may be missing. A row that cannot be a question is
 * reported by its number, never guessed at.
 */
export async function readQuestionSheet(file: File): Promise<{ questions: BankQuestion[]; skipped: number[] }> {
  const { readSheet } = await import("read-excel-file/browser");
  const rows = (await readSheet(file)).map((r) =>
    r.map((c) => (c === null || c === undefined ? "" : String(c).trim())),
  );
  const header = (rows[0] ?? []).map((h) => h.toLowerCase());
  const questions: BankQuestion[] = [];
  const skipped: number[] = [];

  rows.slice(1).forEach((row, i) => {
    if (row.every((c) => !c)) return;
    const get = (name: string) => {
      const col = header.indexOf(name.toLowerCase());
      return col < 0 ? "" : (row[col] ?? "");
    };
    const filled = LETTERS.map((l) => ({ letter: l, th: get(`${l} (TH)`), en: get(`${l} (EN)`) })).filter(
      (o) => o.th || o.en,
    );
    const answer = get("Correct").toUpperCase();
    // the answer is a letter; a number from 1 is understood too
    const letter = /^[1-6]$/.test(answer) ? LETTERS[Number(answer) - 1] : answer;
    const answerIndex = filled.findIndex((o) => o.letter === letter);
    const stemTh = get("Question (TH)");
    const stemEn = get("Question (EN)");
    if ((!stemTh && !stemEn) || filled.length < 2 || answerIndex < 0) {
      skipped.push(i + 2);
      return;
    }
    questions.push({
      stemTh,
      stemEn,
      options: filled.map(({ th, en }) => ({ th, en })),
      answerIndex,
      explainTh: get("Why (TH)"),
      explainEn: get("Why (EN)"),
    });
  });
  return { questions, skipped };
}
