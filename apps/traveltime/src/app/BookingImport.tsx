"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@oskar-lab/i18n/I18nProvider";
import type { TranslationKey } from "@oskar-lab/i18n/messages";
import { ImportError } from "@oskar-lab/imports";
import { bookingToFormDraft, isImportedDuplicate, type BookingDraft } from "../model/booking-import";
import styles from "./BookingImport.module.css";
import shared from "./Travel.module.css";

export default function BookingImport({ disabled, entries, startDate, onContinue, onBack, onDirtyChange }: {
  startDate: string; disabled: boolean; entries: readonly { reference: string; bookingSource: string }[];
  onContinue: (draft: BookingDraft) => void; onBack: () => void; onDirtyChange: () => void;
}) {
  const { t } = useI18n();
  const [reading, setReading] = useState(false), [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function read(file: File) {
    controller.current?.abort();
    const current = new AbortController(); controller.current = current;
    setReading(true); setError("");
    try {
      const { importBookingFile } = await import("@oskar-lab/imports/browser");
      const result = await importBookingFile(file, current.signal);
      if (current.signal.aborted) return;
      if (isImportedDuplicate(result.data, entries)) { setError("duplicate"); return; }
      onDirtyChange(); onContinue(bookingToFormDraft(result.data, startDate));
    } catch (reason) {
      if (!current.signal.aborted) setError(reason instanceof ImportError ? reason.code : "invalid");
    } finally { if (!current.signal.aborted) setReading(false); }
  }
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
  </section>;
}
