"use client";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./DeleteConfirmation.module.css";

/** Shared accessible delete confirmation. Cancellation and unmount always deny deletion. */
export default function useDeleteConfirmation(copy: { title: string; message: string; confirm: string; cancel: string }) {
  const [open, setOpen] = useState(false);
  const resolve = useRef<((accepted: boolean) => void) | null>(null);
  useEffect(() => () => { resolve.current?.(false); resolve.current = null; }, []);
  function finish(accepted: boolean) { resolve.current?.(accepted); resolve.current = null; setOpen(false); }
  return {
    confirmDelete: () => new Promise<boolean>(done => {
      resolve.current?.(false); resolve.current = done; setOpen(true);
    }),
    confirmation: open ? createPortal(<DeleteConfirmation {...copy} onClose={finish} />, document.body) : null,
  };
}

function DeleteConfirmation({ title, message, confirm, cancel, onClose }: {
  title: string; message: string; confirm: string; cancel: string; onClose: (accepted: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const element = dialog.current;
    element?.showModal(); cancelButton.current?.focus();
    return () => { element?.close(); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={id} aria-describedby={`${id}-message`}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(false); }}>
    <h2 id={id}>{title}</h2><p id={`${id}-message`}>{message}</p>
    <div className={styles.actions}>
      <button ref={cancelButton} type="button" onClick={() => onClose(false)}>{cancel}</button>
      <button type="button" className={styles.danger} onClick={() => onClose(true)}>{confirm}</button>
    </div>
  </dialog>;
}
