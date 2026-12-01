/** Coordinates are PDF points, measured from the top-left of an unrotated page. */
export type PdfText = { text: string; x: number; y: number; width: number; height: number };
export type PdfPage = { width: number; height: number; items: PdfText[] };
export type PdfDocument = { pages: PdfPage[] };

export function lines(items: readonly PdfText[]): string[] {
  const rows: { y: number; items: PdfText[] }[] = [];
  for (const item of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (!item.text.trim()) continue;
    const last = rows.at(-1);
    if (last && Math.abs(last.y - item.y) <= 2) last.items.push(item);
    else rows.push({ y: item.y, items: [item] });
  }
  return rows.map(row => row.items.sort((a, b) => a.x - b.x).map(item => item.text.trim()).join(" ").replace(/\s+/g, " ").trim());
}
