import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { bookingHotelGermanPdf, bookingHotelEnglishPdf, createImporter, type ImportFormat, type PdfDocument, type PdfText } from "../src";

// Entirely synthetic geometry fixture. Never copy private PDF contents into tests.
export function syntheticBooking(): PdfDocument {
  const items: PdfText[] = [];
  const add = (text: string, x: number, y: number, width = 20) => items.push({ text, x, y, width, height: 8 });
  add("Buchungsbestätigung", 430, 31, 115);
  add("BUCHUNGSNUMMER:", 430, 43, 66); add("1234.567.890", 498, 43, 62);
  add("PIN-CODE: 9876", 430, 55);
  add("ANREISE", 348, 73); add("ABREISE", 430, 73); add("ZIMMER", 494, 73); add("NÄCHTE", 527, 73);
  add("Example Hotel", 118, 79, 150); add("Adresse:", 118, 93, 32); add("Example Street 1,", 154, 93, 130); add("12345 Sample City", 118, 103, 130);
  add("Telefon:", 118, 114); add("+00 12345", 154, 114); add("PREIS", 44, 164);
  add("Booking.com erhebt bei Gästen keinerlei Buchungsgebühren.", 44, 250, 350);
  add("16", 347, 96); add("DEZEMBER", 338, 108, 39); add("Mittwoch", 342, 118, 32); add("ab 15:00", 348, 130, 29);
  add("17", 429, 96); add("DEZEMBER", 420, 108, 39); add("Donnerstag", 420, 118, 40); add("00:00 - 11:00", 423, 130, 43);
  add("1", 498, 96); add("/", 518, 96); add("1", 532, 96);
  add("Stornierungsgebühren: bis 14. Dezember 2045 23:59", 365, 400, 200);
  return { pages: [{ width: 595, height: 842, items }] };
}
const decoder: ImportFormat<PdfDocument> = { id: "pdf", extensions: [".pdf"], mediaTypes: ["application/pdf"], accepts: () => true, decode: async () => syntheticBooking() };
const mask = bookingHotelGermanPdf(decoder);
describe("Booking.com German offline hotel mask", () => {
  it("extracts only mapped fields and preserves missing years and timezone", () => {
    const doc = syntheticBooking(); expect(mask.matches(doc)).toBe(true);
    const data = mask.parse(doc);
    expect(data.accommodation).toEqual({ name: "Example Hotel", address: "Example Street 1, 12345 Sample City" });
    expect(data.checkIn).toEqual({ date: { day: 16, month: 12, year: null }, window: { from: "15:00", until: null } });
    expect(data.checkOut.window).toEqual({ from: "00:00", until: "11:00" });
    expect(data.missingFields).toEqual(["checkIn.year", "checkOut.year", "timeZone"]);
    expect(JSON.stringify(data)).not.toMatch(/9876|2045|Stornierung|Telefon/);
  });
  it("handles split text tokens and reading-order changes", () => {
    const doc = syntheticBooking(); doc.pages[0].items.reverse();
    expect(mask.parse(doc).reservationNumber).toBe("1234.567.890");
  });
  it("does not recognize flights, English layouts or unlabelled scans", () => {
    for (const replacement of ["DEPARTURE", "ABFLUG", ""]) {
      const doc = syntheticBooking(); doc.pages[0].items.find(i => i.text === "ANREISE")!.text = replacement;
      expect(mask.matches(doc)).toBe(false);
    }
  });
  it.each(["32", "0"])("rejects invalid day %s", day => {
    const doc = syntheticBooking(); doc.pages[0].items.find(i => i.text === "16")!.text = day;
    expect(() => mask.parse(doc)).toThrow("invalid");
  });
  it("rejects changed time layouts instead of interpreting them", () => {
    const doc = syntheticBooking(); doc.pages[0].items.find(i => i.text === "ab 15:00")!.text = "around 3 pm";
    expect(() => mask.parse(doc)).toThrow("invalid");
  });
  it("rejects duplicate anchors", () => {
    const doc = syntheticBooking(); doc.pages[0].items.push({ ...doc.pages[0].items.find(i => i.text === "ANREISE")! });
    expect(mask.matches(doc)).toBe(false);
  });
  it("rejects missing reference rather than substituting a PIN", () => {
    const doc = syntheticBooking(); doc.pages[0].items = doc.pages[0].items.filter(i => i.text !== "1234.567.890");
    expect(() => mask.parse(doc)).toThrow("invalid");
  });
  it("rejects merged confirmations instead of silently importing just the first reservation", () => {
    const doc = syntheticBooking(); doc.pages.push(syntheticBooking().pages[0]);
    expect(() => mask.parse(doc)).toThrow("invalid");
  });
  it.runIf(Boolean(process.env.IMPORT_SAMPLE_GEOMETRY))("reads the user-supplied local sample without logging or storing its contents", async () => {
    const document = JSON.parse(readFileSync(process.env.IMPORT_SAMPLE_GEOMETRY!, "utf8")) as PdfDocument;
    const sampleDecoder = { ...decoder, decode: async () => document };
    const result = await createImporter([bookingHotelGermanPdf(sampleDecoder)]).read({ name: "sample.pdf", bytes: new Uint8Array([1]) });
    expect(result.data.kind).toBe("hotel-reservation");
    expect(result.data.checkIn.date.year).toBeNull();
    expect(result.data.checkOut.date.year).toBeNull();
    expect(result.data.nights).toBe(1);
  });
});

it.runIf(Boolean(process.env.IMPORT_EN_SAMPLE_GEOMETRY))("reads the English local sample with its own mask", () => {
 const doc = JSON.parse(readFileSync(process.env.IMPORT_EN_SAMPLE_GEOMETRY!, "utf8")) as PdfDocument;
 const english = bookingHotelEnglishPdf(decoder);
 expect(english.matches(doc)).toBe(true);
 const result = english.parse(doc);
 expect(result.nights).toBe(3);
 expect(result.checkIn.window).toEqual({from:"14:00",until:"21:00"});
 expect(result.timeZone).toBeNull();
});