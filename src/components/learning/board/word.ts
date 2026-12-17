/** Word files in and out of the text editor. Both libraries are fetched only when needed. */

import type { JSONContent } from "@tiptap/react";
import type { FileChild, ParagraphChild } from "docx";

/** Pictures stay in the file; a saved text only says which one belongs there. */
export type Pictures = Map<string, string>;

/** The words of a .docx as HTML, and its pictures as addresses for this visit. */
export async function readWord(url: string): Promise<{ html: string; pictures: Pictures }> {
  const [res, { default: mammoth }] = await Promise.all([fetch(url), import("mammoth")]);
  if (!res.ok) throw new Error("not reachable");
  const pictures: Pictures = new Map();
  let n = 0;
  const { value } = await mammoth.convertToHtml(
    { arrayBuffer: await res.arrayBuffer() },
    {
      styleMap: ["u => u", "strike => s", "p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => p:fresh"],
      convertImage: mammoth.images.imgElement(async (image) => {
        const name = `docx:${++n}:`;
        const bytes = await image.readAsArrayBuffer();
        const at = URL.createObjectURL(new Blob([bytes], { type: image.contentType }));
        pictures.set(name, at);
        return { src: at };
      }),
    },
  );
  return { html: value, pictures };
}

const swap = (doc: JSONContent, pairs: [string, string][]) => {
  let text = JSON.stringify(doc);
  for (const [from, to] of pairs) text = text.replaceAll(JSON.stringify(from), JSON.stringify(to));
  return JSON.parse(text) as JSONContent;
};
export const packed = (doc: JSONContent, pictures: Pictures) => swap(doc, [...pictures].map(([name, at]) => [at, name]));
export const unpacked = (doc: JSONContent, pictures: Pictures) => swap(doc, [...pictures]);
export const hasPictures = (doc: JSONContent) => JSON.stringify(doc).includes('"docx:');

/** What is in the editor, as a Word file. */
export async function writeWord(doc: JSONContent, name: string): Promise<File> {
  const d = await import("docx");
  const lists: { reference: string; levels: object[] }[] = [];

  const picture = async (n: JSONContent): Promise<ParagraphChild[]> => {
    try {
      const blob = await (await fetch(String(n.attrs?.src))).blob();
      const type = ({ "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/bmp": "bmp" } as const)[blob.type as "image/png"];
      if (!type) return [];
      const size = await createImageBitmap(blob);
      const k = Math.min(1, 600 / size.width);
      return [new d.ImageRun({ type, data: await blob.arrayBuffer(), transformation: { width: Math.round(size.width * k), height: Math.round(size.height * k) } })];
    } catch {
      return [];
    }
  };

  const words = async (nodes: JSONContent[] | undefined): Promise<ParagraphChild[]> => {
    const out: ParagraphChild[] = [];
    for (const n of nodes ?? []) {
      if (n.type === "hardBreak") out.push(new d.TextRun({ break: 1 }));
      else if (n.type === "image") out.push(...(await picture(n)));
      else if (n.type === "text" && n.text) {
        const on = (t: string) => n.marks?.some((m) => m.type === t);
        const href = n.marks?.find((m) => m.type === "link")?.attrs?.href as string | undefined;
        const run = new d.TextRun({
          text: n.text,
          bold: on("bold"),
          italics: on("italic"),
          // Thai is a complex script to Word, with a weight of its own
          boldComplexScript: on("bold"),
          italicsComplexScript: on("italic"),
          strike: on("strike"),
          underline: on("underline") || href ? {} : undefined,
          color: href ? "0061C8" : undefined,
          highlight: on("highlight") ? "yellow" : undefined,
        });
        out.push(href ? new d.ExternalHyperlink({ link: href, children: [run] }) : run);
      }
    }
    return out;
  };

  const blocks = async (nodes: JSONContent[] | undefined, list?: { numbered: string | null; level: number }): Promise<FileChild[]> => {
    const out: FileChild[] = [];
    for (const n of nodes ?? []) {
      if (n.type === "bulletList" || n.type === "orderedList") {
        const level = list ? Math.min(list.level + 1, 8) : 0;
        let numbered: string | null = null;
        if (n.type === "orderedList") {
          numbered = `list${lists.length}`;
          lists.push({
            reference: numbered,
            levels: Array.from({ length: 9 }, (_, i) => ({
              level: i,
              format: d.LevelFormat.DECIMAL,
              text: `%${i + 1}.`,
              start: i === level ? Number(n.attrs?.start ?? 1) : 1,
              alignment: d.AlignmentType.START,
              style: { paragraph: { indent: { left: 720 * (i + 1), hanging: 360 } } },
            })),
          });
        }
        for (const item of n.content ?? []) out.push(...(await blocks(item.content, { numbered, level })));
      } else if (n.type === "table") {
        const rows: InstanceType<typeof d.TableRow>[] = [];
        for (const r of n.content ?? []) {
          const cells: InstanceType<typeof d.TableCell>[] = [];
          for (const c of r.content ?? []) {
            const inside = (await blocks(c.content)) as InstanceType<typeof d.Paragraph>[];
            cells.push(
              new d.TableCell({
                columnSpan: Number(c.attrs?.colspan ?? 1),
                rowSpan: Number(c.attrs?.rowspan ?? 1),
                children: inside.length ? inside : [new d.Paragraph("")],
              }),
            );
          }
          rows.push(new d.TableRow({ children: cells }));
        }
        if (rows.length) out.push(new d.Table({ rows, width: { size: 100, type: d.WidthType.PERCENTAGE } }), new d.Paragraph(""));
      } else if (n.type === "blockquote") out.push(...(await blocks(n.content)));
      else if (n.type === "image") out.push(new d.Paragraph({ children: await picture(n) }));
      else if (n.type === "horizontalRule") out.push(new d.Paragraph({ thematicBreak: true }));
      else {
        const heading =
          n.type === "heading" ? [d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2, d.HeadingLevel.HEADING_3][Number(n.attrs?.level ?? 1) - 1] : undefined;
        out.push(
          new d.Paragraph({
            children: await words(n.content),
            heading,
            spacing: { after: 120 },
            ...(!list ? {} : list.numbered ? { numbering: { reference: list.numbered, level: list.level } } : { bullet: { level: list.level } }),
          }),
        );
      }
    }
    return out;
  };

  const children = await blocks(doc.content);
  const file = new d.Document({
    numbering: { config: lists as never },
    styles: { default: { document: { run: { font: "Sarabun", size: 24 } } } },
    sections: [{ children }],
  });
  return new File([await d.Packer.toBlob(file)], name, { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
