"use client";
import { useState } from "react";
import { useI18n } from "@oskar-lab/i18n/I18nProvider";
import type { TranslationKey } from "@oskar-lab/i18n/messages";
import type { components } from "@oskar-lab/api/backend";
import type { Entry } from "./TravelWorkspace";
import { parseMapEmbedUrl } from "../model/maps";
import { timelinePoint } from "../model/timeline";
import { bookingTimeMeaning, bookingTimeLabel, plannedTimeLabel, editedUtcOffset } from "../model/point-time";
import { categoryTypes, type BookingCategory, type BookingDraft } from "../model/booking-import";
import TimeZoneSelect from "./TimeZoneSelect";
import DateTimeRow from "@oskar-lab/ui/Forms/DateTimeRow";
import styles from "./Travel.module.css";
type Point = components["schemas"]["TravelPoint"];
type Input = components["schemas"]["TravelSaveEntry"];
const kinds: Input["type"][] = [
  "FLIGHT",
  "BOAT",
  "TRAIN",
  "BUS",
  "TRANSFER",
  "HOTEL",
  "APARTMENT",
  "ACTIVITY",
  "RESTAURANT",
  "TOUR",
];
/** Edits booked instants and optional personal plans independently, with role-derived time labels. */
export default function BookingForm({
  entry,
  startDate,
  busy,
  onSave,
  onCancel,
  onDirtyChange,
  initial,
  category,
}: {
  entry: Entry | null;
  startDate: string;
  busy: boolean;
  onSave: (input: Input) => Promise<void>;
  onCancel: () => void;
  onDirtyChange?: () => void;
  initial?: BookingDraft;
  category?: BookingCategory;
}) {
  const { t } = useI18n();
  const label = (key: string) => t(("travel." + key) as TranslationKey);
  const values = entry ?? initial;
  const [type, setType] = useState<Input["type"]>(values?.type ?? (category ? categoryTypes[category][0] : "FLIGHT"));
  const [end, setEnd] = useState(values?.points.length === 2);
  const stay = type === "HOTEL" || type === "APARTMENT",
    transport = ["FLIGHT", "BOAT", "TRAIN", "BUS", "TRANSFER"].includes(type);
  const roles: Point["role"][] = transport
    ? ["DEPARTURE", "ARRIVAL"]
    : stay
      ? ["CHECK_IN", "CHECK_OUT"]
      : end
        ? ["START", "END"]
        : ["START"];
  return (
    <form
      onChange={onDirtyChange}
      className={styles.panel}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const points: Point[] = roles.map((role, index) => {
          const time = String(data.get(`time${index}`) ?? "");
          const plannedTime = String(data.get(`timeline${index}`) ?? "");
          const date = String(data.get(`date${index}`));
          const plannedDate = String(data.get(`timelineDate${index}`) ?? "") || date;
          const zone = String(data.get(`zone${index}`));
          const original = entry?.points.find(point => point.role === role);
          return {
            role,
            date,
            time: time || null,
            timeZone: zone,
            utcOffset: editedUtcOffset(original, date, time, zone, String(data.get(`offset${index}`) ?? "")),
            timeMeaning: bookingTimeMeaning(role, time),
            placeName: String(data.get(`place${stay ? 0 : index}`)),
            address: String(data.get(`address${stay ? 0 : index}`) ?? ""),
            mapEmbedUrl: parseMapEmbedUrl(String(data.get(`map${stay ? 0 : index}`) ?? "")),
            timelineTime: plannedTime || null,
            timelineUtcOffset: editedUtcOffset(original ? timelinePoint(original) : undefined, plannedDate, plannedTime, zone, String(data.get(`timelineOffset${index}`) ?? "")),
            timelineDate: plannedTime ? plannedDate : null,
          };
        });
        void onSave({
          type,
          title: String(data.get("title")),
          notes: String(data.get("notes") ?? ""),
          reference: String(data.get("reference") ?? ""),
          bookingSource: String(data.get("bookingSource") ?? ""),
          points,
          version: entry?.version ?? 0,
        });
      }}
    >
      <h2>{label(entry ? "edit" : "add")}</h2>
      <fieldset disabled={busy}>
        <label>
          {label("type")}
          <select
            value={type}
            onChange={(event) => setType(event.target.value as Input["type"])}
          >
            {(category && !entry ? categoryTypes[category] : kinds).map((kind) => (
              <option key={kind} value={kind}>
                {label(kind)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {label("name")}
          <input
            name="title"
            required
            maxLength={200}
            defaultValue={values?.title}
          />
        </label>
        {stay && <>

                <label>
                  {label("place")}
                  <input
                    name="place0"
                    required
                    maxLength={200}
                    defaultValue={values?.points[0]?.placeName}
                  />
                </label>
                <label>
                  {label("address")}
                  <input
                    name="address0"
                    maxLength={1000}
                    defaultValue={values?.points[0]?.address}
                  />
                </label>
                <label>
                  {label("mapEmbedLink")}
                  <input
                    name="map0"
                    maxLength={16000}
                    defaultValue={values?.points[0]?.mapEmbedUrl ?? ""}
                    onChange={(event) => event.currentTarget.setCustomValidity(
                      event.currentTarget.value.trim() && !parseMapEmbedUrl(event.currentTarget.value)
                        ? label("invalidMapEmbed") : "",
                    )}
                    onBlur={(event) => {
                      const url = parseMapEmbedUrl(event.currentTarget.value);
                      if (url) event.currentTarget.value = url;
                    }}
                  />
                  <small>{label("mapEmbedHelp")}</small>
                </label>
                        </>}
        {!stay && !transport && (
          <label>
            <input
              type="checkbox"
              checked={end}
              onChange={(event) => setEnd(event.target.checked)}
            />
            {label("withEnd")}
          </label>
        )}
        <div className={styles.columns}>
          {roles.map((role, index) => {
            const point = values?.points.find((value) => value.role === role);
            return (
              <fieldset className={styles.point} key={role}>
                <legend>{label(role)}</legend>
{initial?.importedDates?.[role] && !point?.date && <p>{label("date")}: {initial.importedDates[role]}</p>}
<div className={styles.timeHeading}>{label(bookingTimeLabel(role))}</div>
<DateTimeRow>
                <label>
                  {label("date")}
                  <input
                    required
                    name={`date${index}`}
                    type="date"
                    defaultValue={point?.date ?? startDate}
                  />
                </label>
                <label>
                  {label("time")}
                  <input
                    name={`time${index}`}
                    type="time"
                    defaultValue={point?.time?.slice(0, 5)}
                  />
                </label>
</DateTimeRow>
                <div className={styles.plannedFields}>
<div className={styles.timeHeading}>{label(plannedTimeLabel(type, role))}</div>
<DateTimeRow>
<label>{label("date")}<input name={`timelineDate${index}`} type="date" defaultValue={point?.timelineDate ?? point?.date ?? startDate} /></label>
<label>{label("time")}<input name={`timeline${index}`} type="time" defaultValue={point?.timelineTime?.slice(0, 5) ?? ""} /></label>
</DateTimeRow>
                </div>
                <label>
                  {label("zone")}
                  <TimeZoneSelect name={`zone${index}`} initialZone={point?.timeZone || undefined} />
                </label>
                <details>
                  <summary>{label("advancedTime")}</summary>
                  <label>
                    {label("offset")}
                    <input
                      name={`offset${index}`}
                      pattern="Z|[+-][0-9]{2}:[0-9]{2}"
                      placeholder={point?.utcOffset ?? ""}
                    />
                  </label>
                  <label>
                    {label("plannedOffset")}
                    <input name={`timelineOffset${index}`} pattern="Z|[+-][0-9]{2}:[0-9]{2}" placeholder={point?.timelineUtcOffset ?? ""} />
                  </label>
                </details>
                {!stay && <>

                <label>
                  {label("place")}
                  <input
                    name={`place${stay ? 0 : index}`}
                    required
                    maxLength={200}
                    defaultValue={point?.placeName}
                  />
                </label>
                <label>
                  {label("address")}
                  <input
                    name={`address${stay ? 0 : index}`}
                    maxLength={1000}
                    defaultValue={point?.address}
                  />
                </label>
                <label>
                  {label("mapEmbedLink")}
                  <input
                    name={`map${stay ? 0 : index}`}
                    maxLength={16000}
                    defaultValue={point?.mapEmbedUrl ?? ""}
                    onChange={(event) => event.currentTarget.setCustomValidity(
                      event.currentTarget.value.trim() && !parseMapEmbedUrl(event.currentTarget.value)
                        ? label("invalidMapEmbed") : "",
                    )}
                    onBlur={(event) => {
                      const url = parseMapEmbedUrl(event.currentTarget.value);
                      if (url) event.currentTarget.value = url;
                    }}
                  />
                  <small>{label("mapEmbedHelp")}</small>
                </label>
                                </>}
              </fieldset>
            );
          })}
        </div>
        <label>
          {label("bookingSource")}
          <input name="bookingSource" maxLength={160} defaultValue={values?.bookingSource ?? ""} />
        </label>
        <label>
          {label("reference")}
          <input
            name="reference"
            maxLength={120}
            defaultValue={values?.reference}
          />
        </label>
        <label>
          {label("notes")}
          <textarea name="notes" maxLength={4000} defaultValue={values?.notes} />
        </label>
        <div className={styles.actions}>
          <button className={styles.primary} disabled={busy}>
            {label("save")}
          </button>
          <button type="button" onClick={onCancel}>
            {label("cancel")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
