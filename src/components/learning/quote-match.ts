/**
 * Finds where a quoted line stands in a text that says nearly the same.
 *
 * The assistant reads documents through OCR, while the page on screen has its
 * own text: Thai tone marks go missing or change places in PDFs, and spaces
 * and bullets differ. So both sides are reduced to their plain letters and
 * compared by the three-letter pieces they share.
 */

/** Letters and digits only, without Thai tone marks; `at[i]` is where letter i was. */
function plain(text: string) {
  let out = "";
  const at: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    // the Thai marks from maitaikhu to yamakkan
    if (code >= 0x0e47 && code <= 0x0e4e) continue;
    // sara am is written as one mark or as two: only its sara aa is kept
    const ch = code === 0x0e33 ? String.fromCharCode(0x0e32) : text[i]!.toLowerCase();
    if (!/[\p{L}\p{M}\p{N}]/u.test(ch)) continue;
    out += ch[0];
    at.push(i);
  }
  return { out, at };
}

/** The stretch of `text` that says `quote`, as [start, end), or null when nothing is close enough. */
export function findQuote(text: string, quote: string): [number, number] | null {
  const t = plain(text);
  const q = plain(quote).out;
  if (q.length < 4 || t.out.length < 3) return null;

  const exact = t.out.indexOf(q);
  if (exact >= 0) return [t.at[exact]!, t.at[exact + q.length - 1]! + 1];

  const pieces = new Set<string>();
  for (let i = 0; i + 3 <= q.length; i++) pieces.add(q.slice(i, i + 3));
  const n = t.out.length - 2;
  const hit = Array.from({ length: n }, (_, i) => (pieces.has(t.out.slice(i, i + 3)) ? 1 : 0));
  const span = Math.min(n, q.length - 2);
  let sum = 0;
  for (let i = 0; i < span; i++) sum += hit[i]!;
  let best = sum;
  let from = 0;
  for (let i = 1; i + span <= n; i++) {
    sum += hit[i + span - 1]! - hit[i - 1]!;
    if (sum > best) {
      best = sum;
      from = i;
    }
  }
  if (best / (q.length - 2) < 0.5) return null;
  let to = from + span - 1;
  while (from < to && !hit[from]) from++;
  while (to > from && !hit[to]) to--;
  return [t.at[from]!, t.at[Math.min(t.out.length - 1, to + 2)]! + 1];
}
