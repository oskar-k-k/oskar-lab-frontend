"use client";
import { useEffect, useRef } from "react";
const preferenceKey = "traveltime:last-time-zone";
const zones = Array.from({length: 105}, (_, index) => {
  const minutes = index * 15 - 720;
  if (!minutes) return "UTC";
  return `${minutes < 0 ? "-" : "+"}${String(Math.floor(Math.abs(minutes) / 60)).padStart(2,"0")}:${String(Math.abs(minutes) % 60).padStart(2,"0")}`;
});
function offsetLabel(zone: string, date?: string) {
  try {
    const offset = new Intl.DateTimeFormat("en", {timeZone: zone, timeZoneName: "longOffset"}).formatToParts(new Date(date ? date + "T12:00:00Z" : Date.now())).find(part => part.type === "timeZoneName")?.value ?? "GMT";
    return offset.replace("GMT", "UTC").replace(/([+-])0(\d)/, "$1$2").replace(/:00$/, "");
  } catch { return "UTC"; }
}
/** Fixed UTC offsets for new choices; existing regional bookings retain their stored zone. */
export default function TimeZoneSelect({ name, initialZone, date, required = true }: { name: string; initialZone?: string; date?: string; required?: boolean }) {
  const select = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const element = select.current;
    if (!element) return;
    let remembered = "UTC";
    try { remembered = localStorage.getItem(preferenceKey) ?? "UTC"; } catch {}
    const zone = initialZone || (zones.includes(remembered) ? remembered : "UTC");
    const available = zones.includes(zone) ? zones : [...zones, zone];
    element.replaceChildren(...available.map(value => new Option(offsetLabel(value, date), value)));
    element.value = zone;
  }, [initialZone, date]);
  return <select ref={select} name={name} required={required} defaultValue={initialZone ?? "UTC"} onChange={event => {
    try { localStorage.setItem(preferenceKey, event.currentTarget.value); } catch {}
  }}>
    {[...new Set([...zones, ...(initialZone ? [initialZone] : [])])].map(zone => <option key={zone} value={zone}>{offsetLabel(zone, date)}</option>)}
  </select>;
}
