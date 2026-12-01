import { defineTemplate, ImportError, type ImportFormat } from "./registry";
import { lines, type PdfDocument, type PdfPage, type PdfText } from "./pdf";

export type BookingDate = { day: number; month: number; year: number | null };
export type BookingTimeWindow = { from: string | null; until: string | null };
/** Provider DTO, independent of a timeline, backend API or rendering framework. */
export interface BookingHotelReservation {
  provider: "booking.com";
  kind: "hotel-reservation";
  accommodation: { name: string; address: string };
  reservationNumber: string;
  checkIn: { date: BookingDate; window: BookingTimeWindow };
  checkOut: { date: BookingDate; window: BookingTimeWindow };
  nights: number;
  timeZone: null;
  missingFields: readonly ("checkIn.year" | "checkOut.year" | "timeZone")[];
}
const months = ["JANUAR", "FEBRUAR", "MÄRZ", "APRIL", "MAI", "JUNI", "JULI", "AUGUST", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DEZEMBER"];
const weekdays = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const invalid = (): never => { throw new ImportError("invalid"); };
const normalized = (value: string) => value.normalize("NFC").replace(/\s+/g, " ").trim();
function anchors(page: PdfPage, value: string): PdfText[] {
  return page.items.filter(item => normalized(item.text) === value);
}
function anchor(page: PdfPage, value: string): PdfText {
  const found = anchors(page, value);
  return found.length === 1 ? found[0] : invalid();
}
function region(page: PdfPage, left: number, right: number, top: number, bottom: number): string[] {
  return lines(page.items.filter(item => item.x >= left && item.x < right && item.y > top && item.y < bottom));
}
function dateColumn(values: string[]): { date: BookingDate; window: BookingTimeWindow } {
  // This mask supports the German offline confirmation's day / month / weekday / time rows.
  if (values.length !== 4 || !/^\d{1,2}$/.test(values[0])) return invalid();
  const monthMatch = /^([A-ZÄ]+)(?: (\d{4}))?$/.exec(values[1]);
  if (!monthMatch) return invalid();
  const month = months.indexOf(monthMatch[1]) + 1;
  const day = Number(values[0]), year = monthMatch[2] ? Number(monthMatch[2]) : null;
  if (!month || day < 1 || day > new Date(Date.UTC(year ?? 2000, month, 0)).getUTCDate() || (year !== null && (year < 1900 || year > 2200))) return invalid();
  if (!weekdays.includes(values[2])) return invalid();
  if (year !== null && weekdays[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] !== values[2]) return invalid();
  const clock = "([01]\\d|2[0-3]):([0-5]\\d)";
  const text = values[3].replace(/^[^\p{L}\d]+/u, "").trim();
  let from: string | null = null, until: string | null = null;
  if (new RegExp(`^ab ${clock}$`).test(text)) from = text.slice(3);
  else if (new RegExp(`^bis ${clock}$`).test(text)) until = text.slice(4);
  else if (new RegExp(`^${clock} - ${clock}$`).test(text)) [from, until] = text.split(" - ");
  else return invalid();
  return { date: { day, month, year }, window: { from, until } };
}
/** Versioned layout mask: anchors and bounded columns, never document-wide date guessing. */
export function bookingHotelGermanPdf(format: ImportFormat<PdfDocument>) {
  return defineTemplate<PdfDocument, BookingHotelReservation>({
    id: "booking.com/hotel/offline-de/v1", provider: "booking.com", kind: "hotel-reservation", version: 1, format,
    matches(document) {
      const page = document.pages[0];
      return Boolean(page && ["Buchungsbestätigung", "ANREISE", "ABREISE", "ZIMMER", "NÄCHTE", "PREIS"].every(label => anchors(page, label).length === 1)
        && page.items.some(item => item.text.includes("Booking.com")));
    },
    parse(document) {
      if (document.pages.slice(1).some(page => page.items.some(item => /^(BUCHUNGSNUMMER:|ANREISE$|ABREISE$)/.test(normalized(item.text))))) return invalid();
      const page = document.pages[0];
      const arrival = anchor(page, "ANREISE"), departure = anchor(page, "ABREISE"), rooms = anchor(page, "ZIMMER"), nightsLabel = anchor(page, "NÄCHTE"), price = anchor(page, "PREIS");
      if (!(arrival.x < departure.x && departure.x < rooms.x && rooms.x < nightsLabel.x && arrival.y < price.y)
        || [departure, rooms, nightsLabel].some(item => Math.abs(item.y - arrival.y) > 2)) return invalid();
      const addressLabels = page.items.filter(item => /^Adresse:/.test(normalized(item.text)) && item.x < arrival.x && item.y < price.y);
      const telephoneLabels = page.items.filter(item => /^Telefon:/.test(normalized(item.text)) && item.x < arrival.x && item.y < price.y);
      if (addressLabels.length !== 1 || telephoneLabels.length !== 1) return invalid();
      const addressLabel = addressLabels[0], telephone = telephoneLabels[0];
      // Column boundaries sit halfway between the known header centers.
      const center = (item: PdfText) => item.x + item.width / 2;
      const split = (a: PdfText, b: PdfText) => (center(a) + center(b)) / 2;
      const left = center(arrival) - (center(departure) - center(arrival)) / 2;
      const nameLines = region(page, addressLabel.x - 2, left, arrival.y - 12, addressLabel.y - 2);
      const address = region(page, addressLabel.x - 2, left, addressLabel.y - 2, telephone.y - 2).join(" ").replace(/^Adresse:\s*/, "");
      const name = nameLines.join(" ");
      if (!name || name.length > 200 || !address || address.length > 1000) return invalid();
      const checkIn = dateColumn(region(page, left, split(arrival, departure), arrival.y + 2, price.y - 10));
      const checkOut = dateColumn(region(page, split(arrival, departure), split(departure, rooms), arrival.y + 2, price.y - 10));
      const nightRows = region(page, split(rooms, nightsLabel), page.width, arrival.y + 2, price.y - 10);
      if (nightRows.length !== 1 || !/^\d{1,3}$/.test(nightRows[0])) return invalid();
      const nights = Number(nightRows[0]);
      if (nights < 1 || nights > 366) return invalid();
      const confirmation = anchor(page, "Buchungsbestätigung");
      const header = region(page, confirmation.x - 4, page.width, confirmation.y + 2, arrival.y - 2);
      const references = header.filter(line => /^BUCHUNGSNUMMER: /.test(line));
      if (references.length !== 1) return invalid();
      const reference = /^BUCHUNGSNUMMER: (\d{4}\.\d{3}\.\d{3})$/.exec(references[0]);
      if (!reference) return invalid();
      // PIN, guest identity, payment and cancellation data are deliberately outside the DTO.
      return { provider: "booking.com", kind: "hotel-reservation", accommodation: { name, address },
        reservationNumber: reference[1], checkIn, checkOut, nights, timeZone: null,
        missingFields: [...(checkIn.date.year === null ? ["checkIn.year" as const] : []), ...(checkOut.date.year === null ? ["checkOut.year" as const] : []), "timeZone"],
      };
    },
  });
}

/** English offline layout uses the same geometry with an explicit label dictionary. */
export function bookingHotelEnglishPdf(format: ImportFormat<PdfDocument>) {
  const german = bookingHotelGermanPdf(format);
  const labels: Record<string, string> = {
    "Booking Confirmation": "Buchungsbestätigung", "CONFIRMATION NUMBER:": "BUCHUNGSNUMMER:",
    "CHECK-IN": "ANREISE", "CHECK-OUT": "ABREISE", "UNITS": "ZIMMER", "NIGHTS": "NÄCHTE", "PRICE": "PREIS",
    "Address:": "Adresse:", "Phone:": "Telefon:",
    "JANUARY": "JANUAR", "FEBRUARY": "FEBRUAR", "MARCH": "MÄRZ", "APRIL": "APRIL", "MAY": "MAI", "JUNE": "JUNI", "JULY": "JULI", "AUGUST": "AUGUST", "SEPTEMBER": "SEPTEMBER", "OCTOBER": "OKTOBER", "NOVEMBER": "NOVEMBER", "DECEMBER": "DEZEMBER",
    "Sunday": "Sonntag", "Monday": "Montag", "Tuesday": "Dienstag", "Wednesday": "Mittwoch", "Thursday": "Donnerstag", "Friday": "Freitag", "Saturday": "Samstag",
  };
  const translate = (document: PdfDocument): PdfDocument => ({ pages: document.pages.map(page => ({ ...page, items: page.items.map(item => ({ ...item, text: labels[normalized(item.text)] ?? item.text })) })) });
  return defineTemplate<PdfDocument, BookingHotelReservation>({
    id: "booking.com/hotel/offline-en/v1", provider: "booking.com", kind: "hotel-reservation", version: 1, format,
    matches: document => Boolean(document.pages[0] && anchors(document.pages[0], "Booking Confirmation").length === 1 && german.matches(translate(document))),
    parse: document => german.parse(translate(document)),
  });
}
