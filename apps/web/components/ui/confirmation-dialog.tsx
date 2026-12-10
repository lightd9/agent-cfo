"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { cycleTab } from "../../lib/focusable";
import styles from "./confirmation-dialog.module.css";

/** Native modal semantics keep focus, Escape and background interaction consistent. */
export default function ConfirmationDialog({ title, onCancel, children, actions }: {
  title: string;
  onCancel: () => void;
  children: ReactNode;
  actions: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    heading.current?.focus({ preventScroll: true });
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId}
      onKeyDown={(event) => cycleTab(event.nativeEvent, dialog.current)}
      onCancel={(event) => { event.preventDefault(); onCancel(); }}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Review before executing</p>
          <h2 id={titleId} ref={heading} tabIndex={-1}>{title}</h2>
        </div>
        <button type="button" className={styles.close} onClick={onCancel} aria-label="Close transaction review">×</button>
      </header>
      <div className={styles.body}>{children}</div>
      <footer className={styles.actions}>{actions}</footer>
    </dialog>
  );
}
