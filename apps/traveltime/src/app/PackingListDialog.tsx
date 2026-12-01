"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@oskar-lab/i18n/I18nProvider";
import type { TranslationKey } from "@oskar-lab/i18n/messages";
import { usePackingList } from "../hooks/usePackingList";
import { checkPackingItem, packingProgress, validPackingList, type PackingPerson } from "../model/packing";
import styles from "./PackingList.module.css";

/** Directly editable checklist with optimistic background saves. */
export default function PackingListDialog({ tripId, canEdit, onClose, navigation }: { tripId: string; canEdit: boolean; onClose: () => void; navigation?: (leave: (action: () => void) => void, saving: boolean) => ReactNode }) {
  const { t, locale } = useI18n();
  const label = (key: string) => t(("travel." + key) as TranslationKey);
  const state = usePackingList(tripId);

  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState("");
  const [invalid, setInvalid] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();

  const value = state.error === "denied" ? null : state.list;
  const person = value?.people.find(p => p.id === selected) ?? value?.people[0];
  const disabled = state.saving || state.loading || state.offline || state.blocked;
  const count = (items: Parameters<typeof packingProgress>[0]) => {
    const progress = packingProgress(items);
    return `${new Intl.NumberFormat(locale).format(progress.checked)}/${new Intl.NumberFormat(locale).format(progress.total)}`;
  };
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element?.showModal();
    return () => { element?.close(); document.body.style.overflow = overflow; if (trigger?.isConnected) trigger.focus({ preventScroll: true }); };
  }, []);
  const leave = (action: () => void) => {
    if (state.saving) return;

    action();
  };
  const close = () => leave(onClose);
  const changePerson = (change: (person: PackingPerson) => PackingPerson) => {
    if (!value || !person || disabled) return;
    const next = { ...value, people: value.people.map(p => p.id === person.id ? change(p) : p) };
    if (validPackingList(next)) void state.save(next);
  };
  const name = (key: string, initial = "") => window.prompt(label(key), initial)?.trim();
  const confirmDelete = () => window.confirm(label("confirmDelete"));
  const reload = () => {

    setInvalid(false); void state.reload();
  };
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={`${id}-title`}
    onCancel={event => { event.preventDefault(); close(); }}>
    <div className={styles.shell}>
      <header className={styles.header}>
        <h1 id={`${id}-title`}>{label("packingTitle")}</h1>
        {value && <span className={styles.total} aria-label={label("packingTotal")}>
          {count(value.people.flatMap(p => p.groups.flatMap(g => g.items)))}
        </span>}
        <button className={styles.back} type="button" autoFocus disabled={state.saving} aria-label={label("packingBack")} title={label("packingBack")} onClick={close}>←</button>
        {canEdit && <button type="button" className={styles.editToggle} aria-pressed={editing} onClick={() => setEditing(!editing)}>{label("packingEdit")}</button>}
      </header>
      {navigation && <div className={styles.navigation}>{navigation(leave, state.saving)}</div>}
      <div className={styles.content}>
        <div className={styles.toolbar}><span role="status">{state.loading ? label("loading") : state.saving ? label("saving") : state.saved ? label("saved") : ""}</span></div>
        {state.offline && <p role="status" className={styles.notice}>{label("offline")}</p>}
        {(state.error || invalid) && <div className={styles.notice} role="alert">
          <p>{label(invalid || state.error === "invalid" ? "packingInvalid" : state.error === "conflict" ? "packingConflict" : state.error ?? "error")}</p>
          {state.blocked && <p>{label("packingReloadHelp")}</p>}
          <button disabled={state.saving || state.offline || state.loading} onClick={reload}>{label("reload")}</button>
        </div>}
        {value && <>
          <div role="tablist" aria-label={label("packingPeople")} className={styles.tabs}>
            {value.people.map((p, index) => <button key={p.id} type="button" role="tab" id={`${id}-tab-${p.id}`}
              aria-controls={`${id}-panel`} aria-selected={p.id === person?.id} tabIndex={p.id === person?.id ? 0 : -1}
              onClick={() => setSelected(p.id)} onKeyDown={event => {
                const offset = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                if (!offset && event.key !== "Home" && event.key !== "End") return;
                event.preventDefault();
                const next = value.people[event.key === "Home" ? 0 : event.key === "End" ? value.people.length - 1 : (index + offset + value.people.length) % value.people.length];
                setSelected(next.id); document.getElementById(`${id}-tab-${next.id}`)?.focus();
              }}>{p.name || label("packingPerson")}<span>{count(p.groups.flatMap(g => g.items))}</span></button>)}
            {canEdit && editing && <button aria-label={label("packingAddPerson")} disabled={disabled || value.people.length >= 12} onClick={() => {
              const title = name("packingPerson"); if (!title || title.length > 80) return;
              const personId = crypto.randomUUID(); void state.save({ ...value, people: [...value.people, { id: personId, name: title, groups: [] }] }); setSelected(personId);
            }}>＋</button>}
          </div>
          {!value.people.length && <p className={styles.empty}>{label(canEdit ? "packingEmpty" : "packingEmptyViewer")}</p>}
          {person && <section role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${person.id}`} className={styles.panel}>
            {canEdit && editing && <button disabled={disabled} onClick={() => { const title = name("packingPerson", person.name); if (title && title.length <= 80) changePerson(p => ({ ...p, name: title })); }}>{person.name} ✎</button>}
            {!person.groups.length && <p className={styles.empty}>{label("packingNoGroups")}</p>}
            {person.groups.map(group => <section key={group.id} className={styles.group} aria-labelledby={`${id}-group-${group.id}`}>
              <header className={styles.groupHeader}>
                <h2 id={`${id}-group-${group.id}`}>{canEdit && editing ? <button className={styles.rename} disabled={disabled} onClick={() => { const title = name("packingGroup", group.name); if (title && title.length <= 100) changePerson(p => ({...p, groups:p.groups.map(g => g.id === group.id ? {...g,name:title} : g)})); }}>{group.name}</button> : group.name}</h2>
                <span className={styles.counter}>{count(group.items)}</span>
                {canEdit && editing && <button className={styles.deleteIcon} disabled={disabled} aria-label={`${label("packingDeleteGroup")} · ${group.name}`} onClick={() => { if (confirmDelete()) changePerson(p => ({ ...p, groups: p.groups.filter(g => g.id !== group.id) })); }}><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg></button>}
              </header>
              <ul className={styles.items}>{group.items.map(item => <li key={item.id}>
                <label className={item.checked ? styles.checked : undefined}><input type="checkbox" checked={item.checked} disabled={!canEdit || state.loading || state.offline || state.blocked}
                  onChange={event => { void state.save(checkPackingItem(value, person.id, group.id, item.id, event.currentTarget.checked)); }}/><span>{item.name}</span></label>
                {canEdit && editing && <button className={styles.deleteIcon} disabled={disabled} aria-label={`${label("packingDeleteItem")} · ${item.name}`} onClick={() => { if (confirmDelete()) changePerson(p => ({...p,groups:p.groups.map(g => g.id === group.id ? {...g,items:g.items.filter(i => i.id !== item.id)} : g)})); }}><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg></button>}
              </li>)}</ul>
              {!group.items.length && <p className={styles.empty}>{label("packingNoItems")}</p>}
              {canEdit && editing && <button className={styles.add} disabled={disabled || group.items.length >= 100 || value.people.flatMap(p => p.groups.flatMap(g => g.items)).length >= 500}
                onClick={() => { const title = name("packingItem"); if (title && title.length <= 200) changePerson(p => ({ ...p, groups: p.groups.map(g => g.id === group.id ? { ...g, items: [...g.items, { id: crypto.randomUUID(), name: title, checked: false }] } : g) })); }}>＋ {label("packingAddItem")}</button>}
            </section>)}
            {canEdit && editing && <button className={styles.add} disabled={disabled || person.groups.length >= 40 || value.people.flatMap(p => p.groups).length >= 100}
              onClick={() => { const title = name("packingGroup"); if (title && title.length <= 100) changePerson(p => ({ ...p, groups: [...p.groups, { id: crypto.randomUUID(), name: title, items: [] }] })); }}>＋ {label("packingAddGroup")}</button>}
            {canEdit && editing && <button className={styles.deleteTab} disabled={disabled} onClick={() => { if (confirmDelete()) void state.save({...value,people:value.people.filter(p => p.id !== person.id)}); }}>{label("packingDeletePerson")}</button>}
          </section>}
          {!canEdit && <p className={styles.readOnly}>{label("packingReadOnly")}</p>}
        </>}
      </div>
    </div>
  </dialog>;
}
