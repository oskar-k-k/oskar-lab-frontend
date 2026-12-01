import type { BookingDate, BookingHotelReservation } from "@oskar-lab/imports";
import type { components } from "@oskar-lab/api/backend";
type Input = components["schemas"]["TravelSaveEntry"];
export type BookingDraft = Input & { importedDates?: Record<string, string> };
export type BookingCategory = "hotel" | "transport" | "event";
export const categoryTypes: Record<BookingCategory, Input["type"][]> = {
  hotel: ["HOTEL", "APARTMENT"], transport: ["FLIGHT", "BOAT", "TRAIN", "BUS", "TRANSFER"], event: ["ACTIVITY", "RESTAURANT", "TOUR"],
};
export function isImportedDuplicate(reservation: BookingHotelReservation, entries: readonly { reference: string; bookingSource: string }[]) {
  const canonical = (value: string) => value.replace(/[.\s-]/g, "");
  return entries.some(entry => entry.bookingSource.trim().toLowerCase() === "booking.com" && canonical(entry.reference) === canonical(reservation.reservationNumber));
}
function completeDate(date: BookingDate, suppliedYear: string): string {
  if (date.year === null && !/^\d{4}$/.test(suppliedYear)) throw new Error("invalid");
  const year = date.year ?? Number(suppliedYear);
  const result = new Date(Date.UTC(year, date.month - 1, date.day));
  if (year < 1900 || year > 2200 || result.getUTCMonth() !== date.month - 1 || result.getUTCDate() !== date.day) throw new Error("invalid");
  return `${year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}
/** Only explicit user input supplies values absent from the provider document. */
export function bookingToDraft(data: BookingHotelReservation, years: { checkIn: string; checkOut: string }, timeZone: string): BookingDraft {
  if (!timeZone.trim()) throw new Error("invalid");
  const zone = new Intl.DateTimeFormat("en", { timeZone: timeZone.trim() }).resolvedOptions().timeZone;
  const start = completeDate(data.checkIn.date, years.checkIn), end = completeDate(data.checkOut.date, years.checkOut);
  if ((Date.parse(end) - Date.parse(start)) / 86400000 !== data.nights) throw new Error("invalid");
  const point = (role: "CHECK_IN" | "CHECK_OUT", date: string, time: string | null): Input["points"][number] => ({
    role, date, time, timeZone: zone, utcOffset: null,
    timeMeaning: time ? role === "CHECK_IN" ? "NOT_BEFORE" : "NOT_AFTER" : "UNSPECIFIED",
    placeName: data.accommodation.name, address: data.accommodation.address, mapEmbedUrl: null,
    timelineDate: null, timelineTime: null, timelineUtcOffset: null,
  });
  // The timeline has one boundary per station; retain the full printed windows in notes.
  const notes = [["Check-in", data.checkIn.window], ["Check-out", data.checkOut.window]] as const;
  return { type: "HOTEL", title: data.accommodation.name, reference: data.reservationNumber, bookingSource: "Booking.com",
    notes: notes.flatMap(([label, window]) => window.from && window.until ? [`${label}: ${window.from} – ${window.until}`] : []).join("\n"), version: 0,
    points: [point("CHECK_IN", start, data.checkIn.window.from), point("CHECK_OUT", end, data.checkOut.window.until)],
  };
}

/** Opens the normal form without inventing years absent from a confirmation. */
export function bookingToFormDraft(data: BookingHotelReservation, tripStartDate?: string): BookingDraft {
  if (tripStartDate) {
    const year = Number(tripStartDate.slice(0, 4));
    const endYear = year + (data.checkOut.date.month * 100 + data.checkOut.date.day < data.checkIn.date.month * 100 + data.checkIn.date.day ? 1 : 0);
    const completed = bookingToDraft(data, {checkIn: String(year), checkOut: String(endYear)}, "UTC");
    return {...completed, points: completed.points.map(point => ({...point, timeZone: ""}))};
  }
  const point = (role: "CHECK_IN" | "CHECK_OUT", source: BookingHotelReservation["checkIn"], time: string | null): Input["points"][number] => ({
    role, date: source.date.year ? completeDate(source.date, "") : "", time,
    timeZone: "", utcOffset: null, timeMeaning: time ? role === "CHECK_IN" ? "NOT_BEFORE" : "NOT_AFTER" : "UNSPECIFIED",
    placeName: data.accommodation.name, address: data.accommodation.address, mapEmbedUrl: null,
    timelineDate: null, timelineTime: null, timelineUtcOffset: null,
  });
  return { type: "HOTEL", title: data.accommodation.name, reference: data.reservationNumber, bookingSource: "Booking.com", version: 0,
    notes: [["Check-in",data.checkIn.window],["Check-out",data.checkOut.window]].flatMap(([label, window]) => typeof window !== "string" && window.from && window.until ? [`${label}: ${window.from} ... ${window.until}`] : []).join("\n"),
    importedDates: Object.fromEntries([["CHECK_IN", data.checkIn], ["CHECK_OUT", data.checkOut]].map(([role, source]) => [String(role), typeof source !== "string" ? `${source.date.day}.${source.date.month}.${source.date.year ?? "..."}` : ""])),
    points: [point("CHECK_IN",data.checkIn,data.checkIn.window.from),point("CHECK_OUT",data.checkOut,data.checkOut.window.until)],
  };
}
