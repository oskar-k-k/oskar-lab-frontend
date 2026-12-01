import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import type { BookingHotelReservation } from "@oskar-lab/imports";
import { bookingToFormDraft, bookingToDraft, isImportedDuplicate, categoryTypes } from "../src/model/booking-import";
vi.mock("@oskar-lab/i18n/I18nProvider", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
import BookingCategoryPicker from "../src/app/BookingCategoryPicker";
import BookingForm from "../src/app/BookingForm";
const dto: BookingHotelReservation = {
  provider: "booking.com", kind: "hotel-reservation", accommodation: { name: "Example hotel", address: "Example street" },
  reservationNumber: "1234.567.890", nights: 1, timeZone: null, missingFields: ["checkIn.year", "checkOut.year", "timeZone"],
  checkIn: { date: { day: 31, month: 12, year: null }, window: { from: "15:00", until: "22:00" } },
  checkOut: { date: { day: 1, month: 1, year: null }, window: { from: "00:00", until: "11:00" } },
};
describe("import to travel draft", () => {
  it("requires explicit years and timezone, supports year rollover and retains booking time meaning", () => {
    const draft = bookingToDraft(dto, { checkIn: "2026", checkOut: "2027" }, "Europe/Berlin");
    expect(draft.points.map(p => [p.date, p.time, p.timeMeaning])).toEqual([["2026-12-31", "15:00", "NOT_BEFORE"], ["2027-01-01", "11:00", "NOT_AFTER"]]);
    expect(draft.points.every(p => p.timelineTime === null && p.utcOffset === null)).toBe(true);
    expect(draft.bookingSource).toBe("Booking.com");
    expect(draft.notes).toBe("Check-in: 15:00 – 22:00\nCheck-out: 00:00 – 11:00");
  });
  it.each([
    [{ checkIn: "", checkOut: "2027" }, "Europe/Berlin"],
    [{ checkIn: "2026", checkOut: "2026" }, "Europe/Berlin"],
    [{ checkIn: "2026", checkOut: "2027" }, ""],
    [{ checkIn: "2026", checkOut: "2027" }, "Invalid/Zone"],
  ])("rejects missing or contradictory completion", (years, zone) => expect(() => bookingToDraft(dto, years, zone)).toThrow());
  it("detects a repeated provider reservation independently of formatted reference", () => {
    expect(isImportedDuplicate(dto, [{ bookingSource: "Booking.com", reference: "1234567890" }])).toBe(true);
    expect(isImportedDuplicate(dto, [{ bookingSource: "Other", reference: "1234567890" }])).toBe(false);
  });
  it("offers four categories and starts hotel/event forms with the matching type", () => {
    const picker = renderToStaticMarkup(createElement(BookingCategoryPicker, { disabled: false, onChoose: vi.fn() }));
    expect(picker.match(/<button/g)).toHaveLength(5);
    for (const category of ["hotel", "transport", "event"] as const) {
      const form = renderToStaticMarkup(createElement(BookingForm, { category, entry: null, startDate: "2026-01-01", busy: false, onSave: vi.fn(), onCancel: vi.fn() }));
      expect(form).toContain(`value="${categoryTypes[category][0]}" selected=""`);
    }
  });
});

it("opens an imported hotel in the normal form without inventing missing years", () => {
 const draft = bookingToFormDraft(dto);
 expect(draft.type).toBe("HOTEL");
 expect(draft.points[0].date).toBe("");
 expect(draft.importedDates?.CHECK_IN).toBe("31.12....");
 const html = renderToStaticMarkup(createElement(BookingForm, {entry:null,initial:draft,category:"hotel",startDate:"2026-01-01",busy:false,onSave:vi.fn(),onCancel:vi.fn()}));
 expect(html).toContain('name="title" value="Example hotel"');
 expect(html).toContain('type="date" name="date0" value=""');
});
it("fills imported date inputs from the selected trip year and handles New Year", () => {
 const draft = bookingToFormDraft(dto, "2026-12-01");
 expect(draft.points.map(point => point.date)).toEqual(["2026-12-31", "2027-01-01"]);
 expect(draft.points[0].timeZone).toBe("");
});
