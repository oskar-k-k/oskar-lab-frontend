import { bookingHotelGermanPdf, bookingHotelEnglishPdf } from "./booking";
import { createImporter, ImportError, MAX_IMPORT_BYTES, type ImportFormat } from "./registry";
import type { PdfDocument } from "./pdf";

/** Reads text only. No document rendering, scripts, links, OCR, storage or remote services. */
export const browserPdfFormat: ImportFormat<PdfDocument> = {
  id: "pdf", extensions: [".pdf"], mediaTypes: ["application/pdf"],
  accepts: file => /\.pdf$/i.test(file.name) && new TextDecoder().decode(file.bytes.subarray(0, 5)) === "%PDF-",
  async decode(file, signal) {
    if (signal?.aborted) throw new ImportError("cancelled");
    const pdfjs = await import("pdfjs-dist");
    const port = new Worker(new URL("pdfjs-dist/build/pdf.worker.mjs", import.meta.url), { type: "module" });
    const worker = pdfjs.PDFWorker.create({ port });
    const task = pdfjs.getDocument({ data: file.bytes.slice(), worker, useSystemFonts: false, disableFontFace: true, stopAtErrors: true, verbosity: 0 });
    let abort: () => void = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const interrupted = new Promise<never>((_, reject) => {
      abort = () => reject(new ImportError("cancelled"));
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) abort();
      timer = setTimeout(() => reject(new ImportError("timeout")), 15000);
    });
    const extract = async (): Promise<PdfDocument> => {
      const document = await task.promise;
      if (document.numPages > 10) throw new ImportError("tooLarge");
      const pages: PdfDocument["pages"] = [];
      let count = 0, characters = 0;
      for (let number = 1; number <= document.numPages; number++) {
        const page = await document.getPage(number);
        if (page.rotate !== 0) throw new ImportError("unrecognized");
        const viewport = page.getViewport({ scale: 1 });
        const reader = page.streamTextContent().getReader();
        const items: PdfDocument["pages"][number]["items"] = [];
        try {
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            for (const item of chunk.value.items) {
              if (!("str" in item)) continue;
              count++; characters += item.str.length;
              if (count > 50000 || characters > 200000) throw new ImportError("tooLarge");
              const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
              items.push({ text: item.str, x, y, width: item.width, height: item.height });
            }
          }
        } finally { reader.releaseLock(); }
        pages.push({ width: viewport.width, height: viewport.height, items });
        page.cleanup();
      }
      return { pages };
    };
    try { return await Promise.race([extract(), interrupted]); }
    catch (error) {
      if (error instanceof ImportError) throw error;
      if (error instanceof Error && error.name === "PasswordException") throw new ImportError("encrypted");
      throw new ImportError("invalid");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      void task.destroy().catch(() => {});
      worker.destroy();
      port.terminate();
    }
  },
};

export const bookingFileImporter = createImporter([bookingHotelGermanPdf(browserPdfFormat), bookingHotelEnglishPdf(browserPdfFormat)]);
export async function importBookingFile(file: File, signal?: AbortSignal) {
  if (file.size > MAX_IMPORT_BYTES) throw new ImportError("tooLarge");
  if (signal?.aborted) throw new ImportError("cancelled");
  return bookingFileImporter.read({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, signal);
}
