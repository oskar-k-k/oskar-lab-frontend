import { expect, it } from "vitest";
import { browserPdfFormat, importBookingFile } from "../src/browser";
import { MAX_IMPORT_BYTES } from "../src/registry";
it("requires a PDF extension and content signature instead of trusting a filename", () => {
  const bytes = new TextEncoder().encode("%PDF-1.7\n");
  expect(browserPdfFormat.accepts({ name: "confirmation.PDF", bytes })).toBe(true);
  expect(browserPdfFormat.accepts({ name: "confirmation.pdf", bytes: new TextEncoder().encode("not a pdf") })).toBe(false);
  expect(browserPdfFormat.accepts({ name: "confirmation.csv", bytes })).toBe(false);
});
it("rejects oversized and cancelled files before starting a browser decoder", async () => {
  await expect(importBookingFile(new File([new Uint8Array(MAX_IMPORT_BYTES + 1)], "large.pdf"))).rejects.toMatchObject({ code: "tooLarge" });
  await expect(importBookingFile(new File(["%PDF-"], "small.pdf"), AbortSignal.abort())).rejects.toMatchObject({ code: "cancelled" });
});
