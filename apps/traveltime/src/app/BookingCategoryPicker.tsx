"use client";
import { useI18n } from "@oskar-lab/i18n/I18nProvider";
import type { BookingCategory } from "../model/booking-import";
import styles from "./BookingImport.module.css";

export default function BookingCategoryPicker({ disabled, onChoose, onBack }: { disabled: boolean; onChoose: (category: BookingCategory | "import") => void; onBack?: () => void }) {
  const { t } = useI18n();
  const options = [
    { id: "hotel", title: t("travel.categoryHotel"), detail: t("travel.categoryHotelDetail"), icon: <><path d="M4 20V5h16v15M2 20h20M9 20v-5h6v5M8 8h1m6 0h1M8 11h1m6 0h1"/></> },
    { id: "transport", title: t("travel.categoryTransport"), detail: t("travel.categoryTransportDetail"), icon: <><path d="m3 11 7-1 5-7 2 1-3 7 6 2v2l-7-1-3 6-2-1 1-6-6-1Z"/></> },
    { id: "event", title: t("travel.categoryEvent"), detail: t("travel.categoryEventDetail"), icon: <><rect x="4" y="5" width="16" height="16" rx="3"/><path d="M8 3v4m8-4v4M4 10h16m-12 5 3 3 5-5"/></> },
    { id: "import", title: t("travel.importTitle"), detail: t("travel.importSupported"), icon: <><path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5"/></> },
  ] as const;
  return <section className={styles.picker} aria-labelledby="booking-category-title">
    <header className={styles.categoryHeader}>
      <button type="button" disabled={disabled} onClick={onBack} aria-label={t("travel.timeline")}><span aria-hidden="true">‹</span></button>
      <h1 id="booking-category-title">{t("travel.navAdd")}</h1>
    </header>
    <div className={styles.grid}>{options.map(option => <button key={option.id} type="button" disabled={disabled} onClick={() => onChoose(option.id)} className={styles.choice}>
      <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">{option.icon}</svg>
      <span><strong>{option.title}</strong><small>{option.detail}</small></span><span aria-hidden="true">↗</span>
    </button>)}</div>
  </section>;
}
