"use client";
import { useEffect, useRef } from "react";

const preferenceKey = "traveltime:last-time-zone";
const fallback = ["UTC", "Europe/Berlin", "Europe/London", "Europe/Paris", "Europe/Rome", "Europe/Madrid", "Europe/Athens", "Europe/Istanbul", "Asia/Bangkok", "Asia/Dubai", "Asia/Singapore", "Asia/Hong_Kong", "Asia/Tokyo", "Asia/Kolkata", "Australia/Sydney", "Pacific/Auckland", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Toronto", "America/Sao_Paulo", "Africa/Cairo", "Africa/Johannesburg"];
function valid(zone: string) {
  try { new Intl.DateTimeFormat("en", { timeZone: zone }); return true; } catch { return false; }
}

/** Local UI preference only; an existing booking's zone always takes precedence. */
export default function TimeZoneSelect({ name, initialZone, required = true }: { name: string; initialZone?: string; required?: boolean }) {
  const select = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const element = select.current;
    if (!element) return;
    let remembered = "";
    try { remembered = localStorage.getItem(preferenceKey) ?? ""; } catch { /* Storage is optional. */ }
    const zone = initialZone || (valid(remembered) ? remembered : Intl.DateTimeFormat().resolvedOptions().timeZone);
    const zones = [...new Set([...fallback, ...(typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : []), zone])].sort();
    element.replaceChildren(...zones.map(value => new Option(value.replaceAll("_", " "), value)));
    element.value = zone;
  }, [initialZone]);
  return <select ref={select} name={name} required={required} defaultValue={initialZone ?? "UTC"} onChange={event => {
    try { localStorage.setItem(preferenceKey, event.currentTarget.value); } catch { /* Keep selection usable without storage. */ }
  }}>
    {[...new Set([...fallback, ...(initialZone ? [initialZone] : [])])].map(zone => <option key={zone} value={zone}>{zone.replaceAll("_", " ")}</option>)}
  </select>;
}
