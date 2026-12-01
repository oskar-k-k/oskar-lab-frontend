"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@oskar-lab/i18n/I18nProvider";
import type { TranslationKey } from "@oskar-lab/i18n/messages";
import { ImportError, type BookingHotelReservation } from "@oskar-lab/imports";
import { bookingToDraft, isImportedDuplicate, type BookingDraft } from "../model/booking-import";
import styles from "./BookingImport.module.css";
import shared from "./Travel.module.css";

export default function BookingImport({ disabled, entries, onContinue, onBack, onDirtyChange }: {
  disabled: boolean; entries: readonly { reference: string; bookingSource: string }[];
  onContinue: (draft: BookingDraft) => void; onBack: () => void; onDirtyChange: () => void;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<BookingHotelReservation | null>(null);
  const [reading, setReading] = useState(false), [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function read(file: File) {
    controller.current?.abort();
    const current = new AbortController(); controller.current = current;
    setReading(true); setError(""); setData(null);
    try {
      const { importBookingFile } = await import("@oskar-lab/imports/browser");
      const result = await importBookingFile(file, current.signal);
      if (current.signal.aborted) return;
      if (isImportedDuplicate(result.data, entries)) { setError("duplicate"); return; }
      setData(result.data); onDirtyChange();
    } catch (reason) {
      if (!current.signal.aborted) setError(reason instanceof ImportError ? reason.code : "invalid");
    } finally { if (!current.signal.aborted) setReading(false); }
  }
  const dateLabel = (date: BookingHotelReservation["checkIn"]["date"]) => `${String(date.day).padStart(2, "0")}.${String(date.month).padStart(2, "0")}.${date.year ?? "…"}`;
  const windowLabel = (window: BookingHotelReservation["checkIn"]["window"]) => window.from && window.until ? `${window.from} – ${window.until}` : window.from ? `${t("travel.checkInFrom")} ${window.from}` : window.until ? `${t("travel.checkOutUntil")} ${window.until}` : t("travel.dateOnly");
  return <section className={`${shared.panel} ${styles.importPanel}`} aria-labelledby="booking-import-title">
    <button type="button" className={styles.back} disabled={disabled} onClick={onBack}>← {t("travel.importBack")}</button>
    <p className={styles.eyebrow}>BOOKING.COM</p><h1 id="booking-import-title">{t("travel.importTitle")}</h1>
    <p>{t("travel.importSupported")}</p>
    <label className={styles.file}>{t("travel.importChoose")}<input type="file" accept=".pdf,application/pdf" disabled={disabled} onChange={event => {
      const file = event.target.files?.[0]; event.target.value = ""; if (file) void read(file);
    }}/><small>{t("travel.importLimit")}</small></label>
    <p className={styles.muted}>{t("travel.importPrivacy")}</p>
    {reading && <p role="status">{t("travel.importReading")}</p>}
    {error && <p role="alert" className={styles.error}>{t((`travel.importError.${error}`) as TranslationKey)}</p>}
    {data && <form key={data.reservationNumber} onSubmit={event => {
      event.preventDefault(); const values = new FormData(event.currentTarget);
      try {
        const draft = bookingToDraft(data, { checkIn: String(values.get("checkInYear") ?? ""), checkOut: String(values.get("checkOutYear") ?? "") }, String(values.get("zone") ?? ""));
        onContinue(draft);
      } catch { setError("completion"); }
    }}>
      <h2>{t("travel.importReview")}</h2>
      <dl className={styles.preview}>
        <div><dt>{t("travel.name")}</dt><dd>{data.accommodation.name}</dd></div>
        <div><dt>{t("travel.address")}</dt><dd>{data.accommodation.address}</dd></div>
        <div><dt>{t("travel.reference")}</dt><dd>{data.reservationNumber}</dd></div>
        <div><dt>{t("travel.CHECK_IN")}</dt><dd>{dateLabel(data.checkIn.date)} · {windowLabel(data.checkIn.window)}</dd></div>
        <div><dt>{t("travel.CHECK_OUT")}</dt><dd>{dateLabel(data.checkOut.date)} · {windowLabel(data.checkOut.window)}</dd></div>
        <div><dt>{t("travel.importNights")}</dt><dd>{data.nights}</dd></div>
      </dl>
      <p>{t("travel.importMissing")}</p>
      <fieldset disabled={disabled || reading} className={styles.completion}>
        {data.checkIn.date.year === null && <label>{t("travel.importCheckInYear")}<input name="checkInYear" type="number" required min="1900" max="2200" placeholder="YYYY"/></label>}
        {data.checkOut.date.year === null && <label>{t("travel.importCheckOutYear")}<input name="checkOutYear" type="number" required min="1900" max="2200" placeholder="YYYY"/></label>}
        <label>{t("travel.zone")}<input name="zone" required maxLength={64} placeholder="Europe/Berlin" list="import-zones" autoComplete="off"/></label>
        <datalist id="import-zones">{["Europe/Berlin", "Europe/London", "Asia/Bangkok", "Asia/Dubai", "America/New_York", "UTC"].map(zone => <option key={zone} value={zone}/>)}</datalist>
        <button className={shared.primary} type="submit">{t("travel.importContinue")}</button>
      </fieldset>
    </form>}
  </section>;
}
