"use client";
import { useState } from "react";
import { useI18n } from "@oskar-lab/i18n/I18nProvider";
import { parseMapEmbedUrl } from "../model/maps";
import styles from "./SavedPlaces.module.css";

/** Loads a map only after opening this idea's map; never sends chat notes or references. */
export default function SavedMap({ url, title }: { url: string; title: string }) {
  const [open, setOpen] = useState(false);
  const { t } = useI18n();
  let embed = parseMapEmbedUrl(url);
  try {
    const source = new URL(url);
    const query = source.searchParams.get("query") ?? source.searchParams.get("q");
    if (!embed && query && ["www.google.com", "google.com", "maps.google.com"].includes(source.hostname)) {
      embed = "https://www.google.com/maps?" + new URLSearchParams({ q: query, output: "embed" });
    }
  } catch { /* Invalid responses are already rejected by the travel adapter. */ }
  return <div className={styles.savedMap}>
    {embed && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{t("travel.map")}</button>}
    {open && embed && <iframe title={`${t("travel.map")} · ${title}`} src={embed} loading="lazy" referrerPolicy="no-referrer" />}
    <a className={styles.mapLink} href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t("travel.savedMapOpen")}</a>
  </div>;
}
