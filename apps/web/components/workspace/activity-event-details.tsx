"use client";

import { useRef, useState } from "react";
import type { LedgerEntry } from "../../lib/ledger-feed";
import {
  MorphPopover,
  MorphPopoverContent,
  MorphPopoverTrigger,
} from "../motion/popover-morph";
import styles from "./activity-event-details.module.css";

type ActivityEventDetailsProps = {
  entry: LedgerEntry;
  ledger: readonly LedgerEntry[];
};

export default function ActivityEventDetails({
  entry,
  ledger,
}: ActivityEventDetailsProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const relatedEntries = entry.txHash
    ? ledger.filter(
        (related) => related.id !== entry.id && related.txHash === entry.txHash,
      )
    : [];
  const close = () => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

  return (
    <MorphPopover open={open} onOpenChange={setOpen} className={styles.root}>
      <MorphPopoverTrigger>
        <button
          ref={triggerRef}
          type="button"
          className={styles.trigger}
          aria-label={`Event details for ${entry.type.replace(/[_-]/g, " ")} (${entry.id})`}
        >
          <span className={styles.summary}>{entry.detail || "View event details"}</span>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M8 5h11v11M19 5 5 19" />
          </svg>
        </button>
      </MorphPopoverTrigger>
      <MorphPopoverContent
        align="start"
        sideOffset={10}
        initialFocus={closeRef}
        className={styles.popover}
      >
        <div className={styles.header}>
          <div>
            <span className={styles.eyebrow}>RECORDED EVENT</span>
            <h3>Event details</h3>
          </div>
          <button
            ref={closeRef}
            type="button"
            className={styles.close}
            onClick={close}
            aria-label="Close event details"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="m6 6 12 12M6 18 18 6" />
            </svg>
          </button>
        </div>
        <p className={styles.detail}>{entry.detail}</p>
        <dl className={styles.metadata}>
          <div>
            <dt>Event ID</dt>
            <dd><code>{entry.id}</code></dd>
          </div>
          <div>
            <dt>Recorded</dt>
            <dd><time dateTime={entry.ts}>{entry.ts}</time></dd>
          </div>
        </dl>
        {entry.txHash && (
          <section className={styles.related} aria-label="Related recorded events">
            <h4>Related recorded events</h4>
            {relatedEntries.length > 0 ? (
              <ul>
                {relatedEntries.map((related) => (
                  <li key={related.id}>
                    <a href={`#event-${encodeURIComponent(related.id)}`} onClick={close}>
                      {related.type} ({related.id})
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.empty}>No other loaded event shares this transaction reference.</p>
            )}
            <p className={styles.caveat}>
              Shared transaction references only; chronological proximity does not
              establish payment linkage.
            </p>
          </section>
        )}
        <div className={styles.footer}>
          <a href={`#event-${encodeURIComponent(entry.id)}`} onClick={close}>
            Event reference <span aria-hidden="true">↗</span>
          </a>
          <button type="button" className={styles.done} onClick={close}>Close</button>
        </div>
      </MorphPopoverContent>
    </MorphPopover>
  );
}
