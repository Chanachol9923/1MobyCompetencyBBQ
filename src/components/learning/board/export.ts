import { loadPdfjs } from "../PdfReader";
import { BLANK_H, PAGE_W, paint, type Item, type Paper } from "./model";

/** What a board is drawn on top of: the pages of a file, or sheets of paper. */
export type Ground = {
  /** null when there is no end to the paper */
  pages: number | null;
  /** how tall page n is, on a page 1600 wide */
  height: (n: number) => Promise<number>;
  /** page n as a picture, or null for plain paper */
  picture: (n: number, width: number, stop?: AbortSignal) => Promise<HTMLCanvasElement | null>;
  close: () => void;
};

const sheet = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.round(w);
  c.height = Math.round(h);
  return c;
};

/** A tablet gives up on a canvas of more than some 16 million dots. */
const within = (width: number, height: number) => Math.min(width, Math.floor(Math.sqrt((16e6 * PAGE_W) / height)));

export async function groundOf(file: { url: string; kind: "pdf" | "image" } | null): Promise<Ground> {
  if (!file) return { pages: null, height: async () => BLANK_H, picture: async () => null, close: () => {} };
  if (file.kind === "image") {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = file.url;
    await img.decode();
    const height = (PAGE_W * img.naturalHeight) / img.naturalWidth;
    return {
      pages: 1,
      height: async () => height,
      picture: async (_, width) => {
        const w = within(width, height);
        const c = sheet(w, (w * height) / PAGE_W);
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        return c;
      },
      close: () => {},
    };
  }
  const pdfjs = await loadPdfjs();
  const loading = pdfjs.getDocument({ url: file.url });
  const doc = await loading.promise;
  return {
    pages: doc.numPages,
    height: async (n) => {
      const v = (await doc.getPage(n)).getViewport({ scale: 1 });
      return (PAGE_W * v.height) / v.width;
    },
    picture: async (n, width, stop) => {
      const p = await doc.getPage(n);
      if (stop?.aborted) return null;
      const plain = p.getViewport({ scale: 1 });
      const viewport = p.getViewport({ scale: within(width, (PAGE_W * plain.height) / plain.width) / plain.width });
      const c = sheet(viewport.width, viewport.height);
      const work = p.render({ canvas: c, viewport });
      const quit = () => work.cancel();
      stop?.addEventListener("abort", quit);
      try {
        await work.promise;
      } catch (err) {
        if (stop?.aborted) return null;
        throw err;
      } finally {
        stop?.removeEventListener("abort", quit);
      }
      return c;
    },
    close: () => void loading.destroy(),
  };
}

/** The marks a paper has, every 50 units. */
export function rule(g: CanvasRenderingContext2D, paper: Paper, h: number) {
  if (paper === "plain") return;
  g.save();
  g.fillStyle = g.strokeStyle = paper === "dots" ? "#c3cad6" : "#e3e8ef";
  g.lineWidth = 1.5;
  g.beginPath();
  for (let y = 50; y < h; y += 50) {
    if (paper === "dots") for (let x = 50; x < PAGE_W; x += 50) g.rect(x - 1.5, y - 1.5, 3, 3);
    else g.moveTo(0, y), g.lineTo(PAGE_W, y);
  }
  if (paper === "grid") for (let x = 50; x < PAGE_W; x += 50) g.moveTo(x, 0), g.lineTo(x, h);
  if (paper === "dots") g.fill();
  else g.stroke();
  g.restore();
}

async function drawn(ground: Ground, n: number, items: Item[], paper: Paper, width: number) {
  const h = await ground.height(n);
  const c = sheet(width, (width * h) / PAGE_W);
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, c.width, c.height);
  const back = await ground.picture(n, width);
  if (back) g.drawImage(back, 0, 0, c.width, c.height);
  g.scale(width / PAGE_W, width / PAGE_W);
  if (!back) rule(g, paper, h);
  for (const i of items) paint(g, i);
  return c;
}

const blobOf = (c: HTMLCanvasElement, type: string) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("nothing drawn"))), type, 0.9));

export const pagePng = async (ground: Ground, n: number, items: Item[], paper: Paper) =>
  blobOf(await drawn(ground, n, items, paper, 2400), "image/png");

/** Every page as one PDF: a picture on each page, which needs no library. */
export async function boardPdf(
  sheets: { ground: Ground; n: number; items: Item[]; paper: Paper }[],
  onPage: (n: number) => void,
): Promise<Blob> {
  const count = sheets.length;
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let at = 0;
  const put = (chunk: string | Uint8Array) => {
    const bytes = typeof chunk === "string" ? enc.encode(chunk) : chunk;
    parts.push(bytes);
    at += bytes.length;
  };
  const object = (id: number, dict: string, body?: Uint8Array) => {
    offsets[id] = at;
    put(`${id} 0 obj\n${dict}\n`);
    if (body) {
      put("stream\n");
      put(body);
      put("\nendstream\n");
    }
    put("endobj\n");
  };
  put("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Kids [${Array.from({ length: count }, (_, i) => `${3 + i * 3} 0 R`).join(" ")}] /Count ${count} >>`);
  for (let n = 1; n <= count; n++) {
    onPage(n);
    const s = sheets[n - 1]!;
    const c = await drawn(s.ground, s.n, s.items, s.paper, 1800);
    const jpeg = new Uint8Array(await (await blobOf(c, "image/jpeg")).arrayBuffer());
    const id = n * 3;
    const h = Math.round((842 * c.height) / c.width);
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 ${h}] /Resources << /XObject << /Im ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    object(
      id + 1,
      `<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`,
      jpeg,
    );
    const draw = enc.encode(`q 842 0 0 ${h} 0 0 cm /Im Do Q`);
    object(id + 2, `<< /Length ${draw.length} >>`, draw);
  }
  const xref = at;
  const total = 3 + count * 3;
  put(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) put(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  put(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}
