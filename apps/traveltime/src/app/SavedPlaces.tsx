"use client";
import useDeleteConfirmation from "@oskar-lab/ui/Dialogs/useDeleteConfirmation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@oskar-lab/i18n/I18nProvider";
import type { TranslationKey } from "@oskar-lab/i18n/messages";
import { travelRequest, TravelError } from "../services/client";
import { safeSavedUrl, type SavedPlace, type SavedPlacePage } from "../model/saved-places";
import SavedMap from "./SavedMap";
import styles from "./SavedPlaces.module.css";

/** Trip-scoped inspiration library; external services are contacted only when a user opens a saved link. */
export default function SavedPlaces({ tripId, canEdit, onDirtyChange, onBusyChange }: {
  tripId: string; canEdit: boolean; onDirtyChange: (dirty: boolean) => void; onBusyChange: (busy: boolean) => void;
}) {
  const { t } = useI18n();
  const label = (key: string) => t(("travel." + key) as TranslationKey);
  const { confirmDelete, confirmation } = useDeleteConfirmation({title: label("delete"), message: label("confirmDelete"), confirm: label("delete"), cancel: label("cancel")});
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [references, setReferences] = useState<{title:string;url:string}[]>([]);
  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [editing, setEditing] = useState<SavedPlace | null | undefined>(undefined);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [offline, setOffline] = useState(false);
  const [error, setError] = useState<"savedConflict" | "savedInvalid" | "savedLimit" | "denied" | "error" | null>(null);
  const [blocked, setBlocked] = useState(false), [saved, setSaved] = useState(false);
  const [page, setPage] = useState(0), [more, setMore] = useState(false);
  const active = useRef(true), pending = useRef(false);
  const report = useCallback((reason: unknown) => {
    const status = reason instanceof TravelError ? reason.status : 503;
    const limit = reason instanceof TravelError && reason.code === "savedPlaceLimit";
    setError(limit ? "savedLimit" : status === 409 ? "savedConflict" : status === 400 ? "savedInvalid" : [401, 403, 404].includes(status) ? "denied" : "error");
    setBlocked(!limit && status !== 400);
    if ([401, 403, 404].includes(status)) setPlaces([]);
  }, []);
  const load = useCallback(async (next = 0) => {
    setLoading(true);
    try {
      const all: SavedPlace[] = [];
      for (let index = 0; index < 26; index++) {
        const result = await travelRequest<SavedPlacePage>(`/${tripId}/saved?page=${index}`);
        if (!active.current) return;
        all.push(...result.places);
        if (!result.hasMore) break;
      }
      setPlaces(all); setPage(next); setMore(false); setError(null); setBlocked(false);
    } catch (reason) { if (active.current) report(reason); }
    finally { if (active.current) setLoading(false); }
  }, [tripId, report]);
  useEffect(() => {
    active.current = true;
    const start = window.setTimeout(() => { setOffline(!navigator.onLine); void load(); }, 0);
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { active.current = false; window.clearTimeout(start); window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, [load]);
  const disabled = busy || loading || offline || blocked;
  const write = async (action: () => Promise<void>) => {
    if (pending.current || disabled) return;
    pending.current = true; setBusy(true); onBusyChange(true); setError(null); setSaved(false);
    try { await action(); if (active.current) setSaved(true); }
    catch (reason) { if (active.current) report(reason); }
    finally { pending.current = false; if (active.current) { setBusy(false); onBusyChange(false); } }
  };
  return <section className={styles.library} aria-labelledby="saved-places-title">{confirmation}
    <header className={styles.heading}><div><p>{label("savedEyebrow")}</p><h1 id="saved-places-title">{label("navSaved")}</h1></div>
      {canEdit && editing === undefined && <button disabled={disabled} onClick={() => {setReferences([]);setEditing(null);}}>＋ {label("savedAdd")}</button>}
    </header>
    <p className={styles.intro}>{label("savedIntro")}</p>
    <div role="status">{busy ? label("saving") : loading ? label("loading") : saved ? label("saved") : ""}</div>
    {offline && <p role="status">{label("offline")}</p>}
    {error && <div role="alert" className={styles.notice}><p>{label(error)}</p>
      {blocked && <p>{label("savedReloadHelp")}</p>}
      <button disabled={busy || offline || loading} onClick={() => {
        if (editing !== undefined && !window.confirm(label("discardChanges"))) return;
        setEditing(undefined); onDirtyChange(false); void load();
      }}>{label("reload")}</button>
    </div>}
    {editing !== undefined && error !== "denied" && <form key={editing?.id ?? "new"} className={styles.form} onChange={() => onDirtyChange(true)} onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const input = { title: String(data.get("title") ?? "").trim(), url: String(data.get("url") ?? "").trim(), notes: String(data.get("notes") ?? "").trim(), version: editing?.version ?? 0, mapsUrl: String(data.get("mapsUrl") ?? "").trim(), references: references.map((_,index) => ({title:String(data.get(`referenceTitle${index}`) ?? "").trim(),url:String(data.get(`referenceUrl${index}`) ?? "").trim()})) };
      if (!input.title || !safeSavedUrl(input.url) || !safeSavedUrl(input.mapsUrl) || input.references.some(ref => !ref.title || !ref.url || !safeSavedUrl(ref.url))) { setError("savedInvalid"); return; }
      void write(async () => {
        await travelRequest<SavedPlace>(`/${tripId}/saved${editing ? "/" + editing.id : ""}`, editing ? "PUT" : "POST", input);
        if (!active.current) return;
        setEditing(undefined); onDirtyChange(false); await load();
      });
    }}>
      <label>{label("savedTitle")}<input name="title" maxLength={160} required defaultValue={editing?.title ?? ""} disabled={disabled}/></label>
      <label>{label("savedUrl")}<input name="url" type="url" maxLength={2048} placeholder="https://" defaultValue={editing?.url ?? ""} disabled={disabled}/></label>
      <label>{label("savedMaps")}<input name="mapsUrl" type="url" maxLength={2048} placeholder="https://www.google.com/maps/…" defaultValue={editing?.mapsUrl ?? ""} disabled={disabled}/></label>
      <fieldset className={styles.references}><legend>{label("savedReferences")}</legend>
        {references.map((reference,index) => <div key={index} className={styles.referenceRow}>
          <label>{label("savedReferenceTitle")}<input name={`referenceTitle${index}`} required maxLength={120} value={reference.title} onChange={event => setReferences(previous => previous.map((ref,i)=>i===index?{...ref,title:event.target.value}:ref))} disabled={disabled}/></label>
          <label>{label("savedUrl")}<input name={`referenceUrl${index}`} type="url" required maxLength={2048} value={reference.url} onChange={event => setReferences(previous => previous.map((ref,i)=>i===index?{...ref,url:event.target.value}:ref))} disabled={disabled}/></label>
          <button type="button" disabled={disabled} aria-label={label("delete")} onClick={() => {setReferences(previous => previous.filter((_,i) => i!==index));onDirtyChange(true);}}>×</button>
        </div>)}
        <button type="button" disabled={disabled || references.length>=30} onClick={() => {setReferences([...references,{title:"",url:""}]);onDirtyChange(true);}}>＋ {label("savedAddReference")}</button>
      </fieldset>
      <label>{label("notes")}<textarea name="notes" maxLength={8000} rows={3} defaultValue={editing?.notes ?? ""} disabled={disabled}/></label>
      <div className={styles.actions}><button type="submit" disabled={disabled}>{label("save")}</button><button type="button" disabled={busy} onClick={() => { setEditing(undefined); onDirtyChange(false); }}>{label("cancel")}</button></div>
    </form>}
    {!loading && !places.length && !error && editing === undefined && <div className={styles.empty}><svg viewBox="0 0 24 24" width="38" height="38" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4Z"/></svg><h2>{label("savedEmpty")}</h2><p>{label("savedEmptyText")}</p></div>}
    <button type="button" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)}>{label("savedFavorites")}</button>
    <label className={styles.search}>{label("savedSearch")}<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
    <div className={styles.grid}>{[...places].filter(place => (!favoritesOnly || place.heartCount > 0) && `${place.title} ${place.notes}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).sort((a,b) => (favoritesOnly ? b.heartCount-a.heartCount : 0) || a.title.localeCompare(b.title)).map(place => <article key={place.id} className={styles.card}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4Z"/></svg>
      <button className={styles.heart} type="button" aria-pressed={place.liked} aria-label={`${label("savedHeart")} · ${place.title}`} disabled={disabled} onClick={() => {
        const previous=place;setPlaces(items=>items.map(item=>item.id===place.id?{...item,liked:!item.liked,heartCount:item.heartCount+(item.liked?-1:1)}:item));
        void write(async()=>{try {const result=await travelRequest<SavedPlace>(`/${tripId}/saved/${place.id}/heart`,"PUT",{liked:!place.liked});setPlaces(items=>items.map(item=>item.id===result.id?result:item));}catch(reason){setPlaces(items=>items.map(item=>item.id===previous.id?previous:item));throw reason;}});
      }}><svg viewBox="0 0 40 36" width="44" height="40" aria-hidden="true"><path d="M20 33 4 18C-7 6 10-5 20 7 30-5 47 6 36 18Z"/></svg><span>{place.heartCount}</span></button>
      <h2>{place.title}</h2>{place.notes && <details className={styles.referenceList}><summary>{label("notes")}</summary><p>{place.notes}</p></details>}
      {place.url && <a href={place.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{new URL(place.url).hostname} ↗<span className={styles.srOnly}> · {label("savedOpen")}</span></a>}
      {place.mapsUrl && <SavedMap url={place.mapsUrl} title={place.title} />}
      {!!place.references?.length && <details className={styles.referenceList}><summary>{label("savedReferences")} ({place.references.length})</summary><ul>{place.references.map((reference,index)=><li key={index}><a href={reference.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{reference.title} ↗</a></li>)}</ul></details>}
      {canEdit && <div className={styles.actions}><button disabled={disabled || editing !== undefined} onClick={() => {setReferences(place.references ?? []);setEditing(place);}}>{label("edit")}</button>
        <button disabled={disabled || editing !== undefined} onClick={async () => { if (await confirmDelete()) void write(async () => {
          await travelRequest(`/${tripId}/saved/${place.id}?version=${place.version}`, "DELETE"); await load();
        }); }}>{label("delete")}</button></div>}
    </article>)}</div>
    {more && <button disabled={loading || busy || offline || editing !== undefined} onClick={() => void load(page + 1)}>{label("more")}</button>}
  </section>;
}
