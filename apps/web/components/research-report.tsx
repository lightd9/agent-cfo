'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Citation, ResearchArtifact, ResearchFact } from '../../agent/src/research/contract';
import { isResearchArtifactRenderSafe, verifyResearchArtifactIntegrity } from '../lib/research-artifact-integrity';
import styles from '../app/brief/research.module.css';

function FactDetailPopover({ label, locator, calculation }: { label: string; locator: string; calculation?: string }) {
  const id = useId().replace(/:/g, '');
  const trigger = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [position, setPosition] = useState({ top: 12, left: 12, width: 320 });

  function placePopover() {
    const box = trigger.current?.getBoundingClientRect();
    if (!box) return;
    const width = Math.min(360, Math.max(220, window.innerWidth - 24));
    const estimatedHeight = Math.min(250, Math.max(130, window.innerHeight * 0.42));
    const left = Math.min(Math.max(12, box.left), window.innerWidth - width - 12);
    let top = box.bottom + 8;
    if (top + estimatedHeight > window.innerHeight - 12) top = Math.max(12, box.top - estimatedHeight - 8);
    setPosition({ top, left, width });
  }

  function show() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    placePopover();
    setOpen(true);
  }

  function scheduleClose() {
    if (pinned || trigger.current === document.activeElement) return;
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 120);
  }

  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);
  useEffect(() => {
    if (!open) return;
    const reposition = () => placePopover();
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open]);
  useEffect(() => {
    if (!pinned) return;
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (trigger.current?.contains(target) || document.getElementById(id)?.contains(target)) return;
      setPinned(false);
      setOpen(false);
    };
    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, [id, pinned]);

  const content = open && typeof document !== 'undefined' ? createPortal(
    <div
      id={id}
      role="tooltip"
      className={styles.factDetailPanel}
      style={position}
      onMouseEnter={() => { if (closeTimer.current) clearTimeout(closeTimer.current); }}
      onMouseLeave={scheduleClose}
      onKeyDown={(event) => { if (event.key === 'Escape') { setOpen(false); setPinned(false); trigger.current?.focus(); } }}
    >
      <strong>{label}{calculation ? ' · Calculation' : ' · Source locator'}</strong>
      <p>{locator}</p>
      {calculation && <p>{calculation}</p>}
    </div>,
    document.body,
  ) : null;

  return <>
    <button
      ref={trigger}
      type="button"
      className={styles.factDetailTrigger}
      aria-label={`Show source locator${calculation ? ' and calculation' : ''} for ${label}`}
      aria-haspopup="true"
      aria-expanded={open}
      aria-describedby={open ? id : undefined}
      onMouseEnter={show}
      onMouseLeave={scheduleClose}
      onFocus={show}
      onBlur={(event) => {
        if (event.relatedTarget instanceof HTMLElement && event.relatedTarget.id === id) return;
        if (!pinned) setOpen(false);
      }}
      onClick={() => {
        if (pinned) { setPinned(false); setOpen(false); }
        else { setPinned(true); show(); }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') { setPinned(false); setOpen(false); }
      }}
    >
      Details
    </button>
    {content}
  </>;
}

/** Presentation boundary only; the seller and machine buyer run the complete research validator. */
export function asResearchArtifact(value: unknown): ResearchArtifact | null {
  return isResearchArtifactRenderSafe(value) ? value : null;
}

export function displayResearchNumber(value: number, unit: ResearchFact['unit']): string {
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(value);
  return unit === 'USD' ? `$${number} USD` : unit === 'USD/share' ? `$${number} / share` : `${number}%`;
}

export function researchDate(value: string | null | undefined): string {
  if (!value) return 'Not stated';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', ...(value.includes('T') ? { timeStyle: 'short', timeZone: 'UTC' } : { timeZone: 'UTC' }) }).format(date) + (value.includes('T') ? ' UTC' : '');
}

function sourceUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && ['www.sec.gov', 'data.sec.gov', 'investor.nvidia.com'].includes(url.hostname)) return url.href;
  } catch { /* Invalid local saved URLs never become clickable links. */ }
  return undefined;
}
function tokenUrl(value: string): string | undefined {
  try { const url = new URL(value); if (url.protocol === 'https:' && url.hostname === 'api.coinbase.com') return url.href; } catch { /* No unchecked saved URLs. */ }
  return undefined;
}

export default function ResearchReport({ artifact, sample = false, preview = false }: { artifact: ResearchArtifact; sample?: boolean; preview?: boolean }) {
  const prefix = useId().replace(/:/g, '');
  const [integrity, setIntegrity] = useState<'checking' | 'verified' | 'unavailable' | 'invalid'>('checking');
  useEffect(() => {
    let active = true;
    setIntegrity('checking');
    void (async () => {
      try {
        const valid = await verifyResearchArtifactIntegrity(artifact);
        if (active) setIntegrity(valid ? 'verified' : (globalThis.crypto?.subtle ? 'invalid' : 'unavailable'));
      } catch { if (active) setIntegrity('invalid'); }
    })();
    return () => { active = false; };
  }, [artifact]);

  // Keep the recovery controls usable when a saved or fetched value has a
  // malformed nested shape. Hooks above still run on every render; no report
  // field is dereferenced until this runtime boundary has passed.
  if (!isResearchArtifactRenderSafe(artifact)) {
    return <p className={styles.inlineError} role="alert">This saved research artifact has an unsupported format. Its content is withheld. Preserve your receipt and retrieve the original report from the service.</p>;
  }
  const p = artifact.payload;

  const sourceId = (id: string) => `${prefix}-source-${id}`;
  const factId = (id: string) => `${prefix}-fact-${id}`;
  function citations(entry: Pick<Citation, 'sourceIds' | 'factIds'>) {
    return <span className={styles.citations}>
      {entry.factIds.map(id => <a key={`fact-${id}`} href={`#${factId(id)}`}>{p.facts.find(fact => fact.id === id)?.label ?? id}</a>)}
      {entry.sourceIds.map(id => <a key={id} href={`#${sourceId(id)}`} aria-label={`Source ${id}`}>[{id}]</a>)}
    </span>;
  }
  function narrative(title: string, entries: Citation[], description?: string, id?: string) {
    return <section className={styles.section}>
      <h3 id={id}>{title}</h3>
      {description && <p className={styles.muted}>{description}</p>}
      <ul className={styles.reasonList}>{entries.map((entry, index) => <li key={index}><p>{entry.text}</p>{citations(entry)}</li>)}</ul>
    </section>;
  }

  if (integrity === 'invalid') return <p className={styles.inlineError} role="alert">This saved report does not match its artifact hash. Its content is withheld. Preserve your receipt and retrieve the original brief from the service.</p>;
  if (integrity !== 'verified') return <p className={styles.inlineStatus} role="status">{integrity === 'checking' ? 'Verifying the saved report before displaying its contents…' : 'Browser integrity verification is unavailable. Preserve your receipt and retrieve the original brief from the service.'}</p>;
  const fullReport = <>
    <div className={styles.arguments}>
      {narrative('Bull case', p.bullCase, 'Supports the business thesis; interpretation, not a forecast.', 'reader-bull-case')}
      {narrative('Bear case', p.bearCase, 'What could challenge the thesis.', 'reader-bear-case')}
    </div>
    {narrative('Key risks', p.risks, undefined, 'reader-risks')}
    <section className={styles.section} id="reader-watchlist">
      <h3>What would change the thesis</h3>
      <ol className={styles.watchList}>{p.thesisChanges.map((entry, index) => <li key={index}>
        <strong>{entry.observable}</strong>
        <span className={styles.direction}>{entry.direction === 'either' ? 'Could strengthen or weaken' : entry.direction === 'strengthen' ? 'Would strengthen' : 'Would weaken'}</span>
        <p>{entry.text}</p>{citations(entry)}
      </li>)}</ol>
    </section>
    <section className={`${styles.section} ${styles.tokenPanel}`} id="reader-token-reference">
      <p className={styles.eyebrow}>Separate reference telemetry</p>
      <h3>NVDAc token reference</h3>
      <p>{p.tokenReference.note}</p>
      {tokenUrl(p.tokenReference.sourceUrl) && <p><a href={tokenUrl(p.tokenReference.sourceUrl)} target="_blank" rel="noreferrer">Coinbase token-reference source</a></p>}
      <dl className={styles.metadata}>
        <div><dt>Availability</dt><dd>{p.tokenReference.status === 'available' ? 'Available snapshot' : 'Unavailable — no value asserted'}</dd></div>
        {p.tokenReference.status === 'available' && <>
          <div><dt>Reference NAV</dt><dd>{displayResearchNumber(p.tokenReference.navUsd!, 'USD')}</dd></div>
          <div><dt>UI multiplier</dt><dd>{new Intl.NumberFormat('en-US', { maximumFractionDigits: 12 }).format(p.tokenReference.multiplier!)}</dd></div>
          <div><dt>Source timestamp</dt><dd>{researchDate(p.tokenReference.sourceTimestamp)}</dd></div>
        </>}
        <div><dt>Market / feed status</dt><dd>{p.tokenReference.freezeStatus}</dd></div>
        <div><dt>Fetched</dt><dd>{researchDate(p.tokenReference.fetchedAt)}</dd></div>
      </dl>
      <p className={styles.muted}>Token NAV is not NVIDIA&apos;s exchange share price and does not substantiate its reported business results. Mainnet telemetry is read-only; execution uses Base Sepolia test assets.</p>
    </section>
    <section className={styles.section} id="reader-sources">
      <h3>Sources and retained evidence</h3>
      <p className={styles.muted}>Each fact and argument points to this source register. Publication, reporting period and retrieval time describe different dates.</p>
      <ol className={styles.sourceList}>{p.sources.map(source => <li key={source.id} id={sourceId(source.id)}>
        <strong>[{source.id}] {source.title}</strong>
        {sourceUrl(source.url) ? <a href={sourceUrl(source.url)} target="_blank" rel="noreferrer">Open primary source<span className={styles.visuallyHidden}>: {source.title} (opens in a new tab)</span></a> : <p>Source URL unavailable.</p>}
        <p>Published {researchDate(source.publishedAt)} · Report period {researchDate(source.reportPeriod)} · Retrieved {researchDate(source.fetchedAt)}</p>
        {source.accession && <p>Filing accession: <code>{source.accession}</code></p>}
        <details><summary>Retained source fingerprint</summary><code className={styles.hash}>{source.sha256}</code></details>
      </li>)}</ol>
    </section>
    <section className={styles.section} id="reader-limitations">
      <h3>Coverage and limitations</h3>
      <p>Latest issuer filing checked: {researchDate(p.coverage.latestFilingDate)}. {p.coverage.status === 'current-checked' ? 'Current at the declared evidence-check time.' : 'Coverage is incomplete; this revision is not available for a new purchase.'}</p>
      {p.coverage.unincorporatedDisclosures.length > 0 && <div className={styles.inlineWarning}><strong>Newer disclosures not incorporated</strong><ul>{p.coverage.unincorporatedDisclosures.map((value, i) => <li key={i}>{value}</li>)}</ul></div>}
      <ul>{p.limitations.map((value, index) => <li key={index}>{value}</li>)}</ul>
      <p className={styles.muted}>Writing method: {p.generation.method === 'openai' ? `OpenAI structured synthesis (${p.generation.model}); facts and citations checked by deterministic validation.` : 'Precomputed source-checked reference report. No runtime model call was made; a purchase of this revision demonstrates delivery of the dated reference snapshot.'}</p>
      <p>{p.disclaimer}</p>
    </section>
  </>;

  return <article className={styles.report} aria-label={sample ? 'Public research sample' : 'Purchased research report'}>
    <header className={styles.reportHeader}>
      <p className={styles.eyebrow}>{sample ? 'Public sample · no purchase required' : 'Your purchased revision'}</p>
      <h2>{p.title}</h2>
      <p>{p.question}</p>
      {p.generation.method === 'reference-reviewed' && <p className={styles.inlineStatus}><strong>Dated reference</strong> · Checked {researchDate(p.evidenceCheckedAt)}. Fixed source snapshot; disclosures are not refreshed when read.</p>}
      <dl className={styles.metadata}>
        <div><dt>Reporting period</dt><dd>{p.reportingPeriod.label}</dd></div>
        <div><dt>Evidence checked</dt><dd>{researchDate(p.evidenceCheckedAt)}</dd></div>
        <div><dt>Product revision</dt><dd>{p.revision}</dd></div>
        <div><dt>Report integrity</dt><dd><span className={styles.verifiedMark}><span aria-hidden="true">✓</span> Verified</span></dd></div>
      </dl>
      <details className={styles.artifactDetails}><summary>Artifact identity and content hash</summary><p className={styles.muted}>This identity belongs to this exact report, independently of its payment receipt.</p><code className={styles.hash}>{artifact.artifactId}</code><p className={styles.hash}><strong>SHA-256 </strong>{artifact.artifactHash}</p></details>
    </header>
    <section className={styles.atAGlance} aria-labelledby="reader-at-a-glance">
      <div className={styles.atAGlanceHeading}><p className={styles.eyebrow}>THE NUMBERS</p><h3 id="reader-at-a-glance">At a glance</h3></div>
      <div className={styles.keyFigures}>{p.facts.slice(0, 3).map(fact => <div className={styles.keyFigure} key={fact.id}>
        <span>{fact.label}</span><strong>{displayResearchNumber(fact.value, fact.unit)}</strong><small>{fact.periodKind}{fact.periodEnd ? ` · ended ${researchDate(fact.periodEnd)}` : ''}</small>
      </div>)}</div>
    </section>
    <section className={styles.section} id="reader-summary">
      <h3>Executive summary</h3>
      {p.executiveSummary[0] && <div className={styles.summaryLead}><p>{p.executiveSummary[0].text}</p>{citations(p.executiveSummary[0])}</div>}
      {p.executiveSummary.slice(1).map((entry, index) => <div className={styles.summaryParagraph} key={index}><p>{entry.text}</p>{citations(entry)}</div>)}
    </section>
    <section className={styles.section} id="reader-facts">
      <h3>Reported facts and calculations</h3>
      <p className={styles.muted}>Units and periods travel with every figure. A year-to-date fact is not a quarterly result.</p>
      <div className={styles.tableWrap} role="region" aria-label="Reported financial facts" tabIndex={0}>
        <table className={styles.factTable}>
          <caption>Company facts retained in this revision</caption>
          <thead><tr><th scope="col">Fact</th><th scope="col">Reported value</th><th scope="col">Period / comparison</th><th scope="col">Evidence</th></tr></thead>
          <tbody>{p.facts.map(fact => <tr key={fact.id} id={factId(fact.id)}>
            <th scope="row">{fact.label}<span className={styles.factBasis}>{fact.basis === 'calculated' ? 'Calculated from reported facts' : 'Reported'}</span></th>
            <td><strong>{displayResearchNumber(fact.value, fact.unit)}</strong></td>
            <td><span>{fact.periodKind} · {fact.periodStart ? `${researchDate(fact.periodStart)} – ` : 'Ended '}{researchDate(fact.periodEnd)}</span>{fact.comparison && <p className={styles.comparison}>Comparable {fact.comparison.periodKind}: {displayResearchNumber(fact.comparison.value, fact.unit)}<br />Ended {researchDate(fact.comparison.periodEnd)}</p>}</td>
            <td>{citations({ sourceIds: fact.sourceIds, factIds: [] })}<FactDetailPopover label={fact.label} locator={fact.locator} calculation={fact.calculation} /></td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>
    {preview ? <details className={styles.fullSample}><summary>Read the full public sample: arguments, risks and sources</summary>{fullReport}</details> : fullReport}
  </article>;
}
