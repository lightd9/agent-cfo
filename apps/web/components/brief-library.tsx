'use client';

import { useEffect, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { parseReceiptBackup, readBriefPurchases, recordBriefPurchase, retrieveBrief, withBriefPaymentLock, RECEIPT_BACKUP_MAX_BYTES, type BriefArtifactExpectation, type BriefPurchase } from '../lib/brief-recovery';
import ResearchReport, { asResearchArtifact, researchDate } from './research-report';
import styles from '../app/brief/research.module.css';

function strings(value: unknown): string[] { return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []; }

function LegacyReport({ brief }: { brief: Record<string, unknown> }) {
  const reference = brief.referenceSnapshot as Record<string, unknown> | null;
  const paragraphs = [
    ['Methodology', brief.methodology], ['Template analysis', brief.thesis],
    ['Facts and interpretation', brief.factsVsOpinions], ['Reference availability', brief.dataAvailability],
  ].filter((entry): entry is [string, string] => typeof entry[1] === 'string');
  return <article className={styles.legacy}>
    <p className={styles.eyebrow}>Legacy purchased template</p>
    <h2>{typeof brief.brief === 'string' ? brief.brief : 'Original educational brief'}</h2>
    <p className={styles.notice}>This is the original template product delivered with this historical receipt. It has no source-grounded research artifact or content hash. A newer report does not replace this purchase.</p>
    {typeof brief.generatedAt === 'string' && <p className={styles.muted}>Original delivery: {researchDate(brief.generatedAt)}</p>}
    {paragraphs.map(([heading, value]) => <section key={heading}><h3>{heading}</h3><p>{value}</p></section>)}
    {strings(brief.risks).length > 0 && <section><h3>Template risks</h3><ul>{strings(brief.risks).map((value, index) => <li key={index}>{value}</li>)}</ul></section>}
    {strings(brief.sources).length > 0 && <section><h3>Original reference links</h3><ul>{strings(brief.sources).map((value, index) => {
      let valid = false; try { valid = new URL(value).protocol === 'https:'; } catch { /* Plain text only. */ }
      return <li key={index}>{valid ? <a href={value} target="_blank" rel="noreferrer">{value}</a> : value}</li>;
    })}</ul></section>}
    {reference && <section><h3>Original NVDAc token snapshot</h3><p className={styles.muted}>This is retained token-reference telemetry, not issuer earnings research.</p><dl className={styles.metadata}>{Object.entries(reference).filter(([, value]) => typeof value === 'string' || typeof value === 'number').map(([key, value]) => <div key={key}><dt>{key.replace(/([A-Z])/g, ' $1')}</dt><dd>{String(value)}</dd></div>)}</dl></section>}
    {typeof brief.disclaimer === 'string' && <section><h3>Limitations</h3><p>{brief.disclaimer}</p></section>}
  </article>;
}

export default function BriefLibrary({ receiptOnly = false }: { receiptOnly?: boolean }) {
  const [purchases, setPurchases] = useState<BriefPurchase[]>([]);
  const [selected, setSelected] = useState('');
  const [txHash, setTxHash] = useState('');
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('');
  const [retrievalConfirmed, setRetrievalConfirmed] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!retrievalConfirmed) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setRetrievalConfirmed(false);
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [retrievalConfirmed]);
  useEffect(() => {
    try {
      const history = readBriefPurchases(localStorage);
      setPurchases(history);
      const requested = new URLSearchParams(window.location.search).get('txHash');
      setSelected(history.find(p => p.txHash.toLowerCase() === requested?.toLowerCase())?.txHash ?? history[0]?.txHash ?? '');
    } catch (cause) { setError(true); setMessage(cause instanceof Error ? cause.message : 'Receipt history unavailable.'); }
    finally { setReady(true); }
  }, []);
  const purchase = purchases.find(p => p.txHash === selected);
  const artifact = asResearchArtifact(purchase?.brief.artifact);
  const payment = purchase?.brief.payment as { payer?: string; mode?: string } | undefined;

  async function recover(hash: string, key: string, expected?: BriefArtifactExpectation) {
    setRetrievalConfirmed(false);
    setBusy(true); setError(false); setMessage('Retrieving your paid brief…');
    try {
      const previous = purchases.find(item => item.txHash.toLowerCase() === hash.trim().toLowerCase());
      const original = asResearchArtifact(previous?.brief.artifact);
      const expectedHash = expected?.artifactHash ?? original?.artifactHash;
      const expectedRevision = expected?.revision ?? original?.payload.revision;
      if (expected?.artifactHash && original && original.artifactHash.toLowerCase() !== expected.artifactHash.toLowerCase()) {
        throw new Error('This receipt backup belongs to a different report revision. Nothing was saved.');
      }
      const result = await retrieveBrief(hash.trim(), key.trim(), fetch, {
        ...(expectedHash ? { artifactHash: expectedHash } : {}),
        ...(expectedRevision ? { revision: expectedRevision } : {}),
        ...(expected?.orderId ? { orderId: expected.orderId } : {}),
      });
      if (original && asResearchArtifact(result.artifact)?.artifactHash !== original.artifactHash) throw new Error('The retrieved artifact differs from your purchased revision. Your original browser copy and receipt were preserved.');
      const saved = await withBriefPaymentLock(async () => recordBriefPurchase(localStorage, result, expected?.receivedAt ? { receivedAt: expected.receivedAt } : {}));
      setPurchases(readBriefPurchases(localStorage)); setSelected(saved.txHash);
      setToken(''); setTxHash('');
      setMessage('Paid brief retrieved and saved with your receipt in this browser.');
      setRetrievalConfirmed(true);
    } catch (cause) { setError(true); setMessage(cause instanceof Error ? cause.message : 'Recovery failed. Keep your recovery key and retry.'); }
    finally { setBusy(false); }
  }
  async function importReceipt(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setRetrievalConfirmed(false);
    if (file.size > RECEIPT_BACKUP_MAX_BYTES) {
      setError(true); setMessage('Receipt backup is too large. Choose the JSON file downloaded from this browser.');
      return;
    }
    setBusy(true); setError(false); setMessage('Reading your receipt backup…');
    try {
      const receipt = parseReceiptBackup(await file.text());
      await recover(receipt.txHash, receipt.recoveryToken, {
        ...(receipt.artifact ? { artifactHash: receipt.artifact.artifactHash, revision: receipt.artifact.revision } : {}),
        ...(receipt.orderId ? { orderId: receipt.orderId } : {}),
        ...(receipt.receivedAt ? { receivedAt: receipt.receivedAt } : {}),
      });
    } catch (cause) {
      setBusy(false); setError(true); setMessage(cause instanceof Error ? cause.message : 'Receipt backup could not be imported.');
    }
  }
  function downloadReceipt() {
    if (!purchase) return;
    const file = new Blob([JSON.stringify({ version: 2, txHash: purchase.txHash, recoveryToken: purchase.recoveryToken, receivedAt: purchase.receivedAt,
      orderId: typeof purchase.brief.orderId === 'string' ? purchase.brief.orderId : null,
      artifact: artifact ? { schemaVersion: artifact.schemaVersion, artifactId: artifact.artifactId, artifactHash: artifact.artifactHash, revision: artifact.payload.revision } : null,
      legacyTemplate: !artifact,
    }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url; link.download = `brief-receipt-${purchase.txHash.slice(2, 12)}.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className={styles.library}>
    {purchases.length > 0 && <label className={styles.purchasePicker}>
      <span>Saved purchases</span>
      <select value={selected} onChange={event => setSelected(event.target.value)}>
        {purchases.map(p => <option key={p.txHash} value={p.txHash}>{new Date(p.receivedAt).toLocaleString()} · {p.txHash.slice(0, 10)}…{p.txHash.slice(-6)}</option>)}
      </select>
    </label>}
    {purchase ? receiptOnly ? <>
      <article className={styles.receiptDocument} aria-labelledby="payment-receipt-title">
        <header className={styles.receiptHeader}>
          <div className={styles.receiptTitle}>
            <span className={styles.receiptCoin} aria-hidden="true"><span>$</span></span>
            <div>
              <p className={styles.eyebrow}>SETTLED ON BASE SEPOLIA</p>
              <h2 id="payment-receipt-title">Payment receipt</h2>
              <p className={styles.receiptSubhead}>{new Date(purchase.receivedAt).toLocaleString()}</p>
            </div>
          </div>
          <p className={styles.receiptPaid}><span aria-hidden="true">✓</span> Confirmed</p>
        </header>
        <div className={styles.receiptTotal}>
          <p>AMOUNT PAID</p>
          <strong>5 <span>test USDC</span></strong>
          <small>One fixed revision · NVIDIA research brief</small>
        </div>
        <div className={styles.receiptReference}>
          <div>
            <span>Transaction</span>
            <code>{purchase.txHash.slice(0, 12)}…{purchase.txHash.slice(-8)}</code>
          </div>
          <a href={`https://sepolia.basescan.org/tx/${purchase.txHash}`} target="_blank" rel="noreferrer">
            View on BaseScan <span aria-hidden="true">↗</span>
          </a>
        </div>
        <details className={styles.receiptDetails}>
          <summary>Full settlement details</summary>
          <dl className={styles.metadata}>
            <div><dt>Full transaction hash</dt><dd className={styles.hash}>{purchase.txHash}</dd></div>
            <div><dt>Buyer</dt><dd className={styles.hash}>{payment?.payer ?? 'Not retained in this legacy receipt'}</dd></div>
            <div><dt>Payment mode</dt><dd>{payment?.mode ?? 'Not stated'}</dd></div>
            {artifact ? <><div><dt>Report revision</dt><dd>{artifact.payload.revision}</dd></div><div><dt>Artifact SHA-256</dt><dd className={styles.hash}>{artifact.artifactHash}</dd></div><div><dt>Order</dt><dd className={styles.hash}>{String(purchase.brief.orderId ?? 'Not stated')}</dd></div></> : <div><dt>Original product</dt><dd>Legacy template; no research hash</dd></div>}
          </dl>
        </details>
        <div className={styles.receiptActions}>
          <a className={styles.primaryReceiptAction} href={`/brief/read?txHash=${encodeURIComponent(purchase.txHash)}`}>Open research reader <span aria-hidden="true">→</span></a>
          <button disabled={busy || !ready} onClick={() => void recover(purchase.txHash, purchase.recoveryToken)}>Restore brief</button>
        </div>
        <details className={styles.backupDetails}>
          <summary>Save a recovery copy</summary>
          <p>Your receipt and brief stay in this browser. Keep a private backup before clearing browser data; its recovery key grants access to the purchase.</p>
          <button onClick={downloadReceipt}>Download receipt backup</button>
        </details>
      </article>
    </> : <>
      <div className={styles.readerLayout}>
        <aside className={styles.readerAside}>
          <nav className={styles.readerContents} aria-label="Report contents">
            <strong>In this brief</strong>
            <a href="#reader-summary">Executive summary</a>
            <a href="#reader-facts">Key figures</a>
            <a href="#reader-bull-case">Bull case</a>
            <a href="#reader-bear-case">Bear case</a>
            <a href="#reader-risks">Key risks</a>
            <a href="#reader-watchlist">What to watch</a>
            <a href="#reader-sources">Sources</a>
          </nav>
        </aside>
        <div className={styles.readerMain}>
          <section className={styles.purchaseStamp} aria-label="Purchase status">
            <span className={styles.purchaseStampIcon} aria-hidden="true">✓</span>
            <div><strong>Purchased revision</strong><span>Saved in this browser · {new Date(purchase.receivedAt).toLocaleDateString()}</span></div>
            <a href={`/brief/receipt?txHash=${encodeURIComponent(purchase.txHash)}`}>View receipt <span aria-hidden="true">→</span></a>
          </section>
          {artifact ? <ResearchReport artifact={artifact} /> : purchase.brief.artifact ? <p role="alert" className={styles.inlineError}>This saved research artifact has an unsupported format. Preserve your receipt and retrieve the original report from the service.</p> : <LegacyReport brief={purchase.brief} />}
        </div>
      </div>
    </> : <section className={styles.emptyState}>
      <p className={styles.eyebrow}>{receiptOnly ? 'NO SAVED RECEIPT' : 'NO SAVED BRIEF'}</p>
      <h2>{receiptOnly ? 'No purchase saved yet' : 'Your reader is ready'}</h2>
      <p>{receiptOnly ? 'Import your private receipt backup or enter the settlement hash and recovery key to restore a purchase.' : 'Open a saved purchase from your receipts, or buy a research brief to start reading.'}</p>
      {!receiptOnly && <a className={styles.emptyAction} href="/brief/receipt">Open receipts &amp; recovery <span aria-hidden="true">→</span></a>}
    </section>}
    {receiptOnly && <section className={styles.recoverySection} aria-labelledby="recovery-heading">
      <div className={styles.sectionHeading}>
        <div><p className={styles.eyebrow}>NEED ACCESS?</p><h2 id="recovery-heading">Recover a purchase</h2></div>
        <p className={styles.sectionIntro}>Restore the paid brief from your backup or recovery details.</p>
      </div>
      <details className={styles.recoveryPanel}>
        <summary>Choose a backup or enter details</summary>
        <div className={styles.recoveryFields}>
          <label>Receipt backup JSON
            <input type="file" accept="application/json,.json" onChange={event => void importReceipt(event)} disabled={busy || !ready} />
            <span className={styles.muted}>Choose the private JSON downloaded from this browser (maximum 64 KiB). The file is used only to retrieve this paid receipt.</span>
          </label>
          <p className={styles.muted}>You can also enter the transaction hash and recovery key manually.</p>
          <form className={styles.recoveryForm} onSubmit={event => { event.preventDefault(); void recover(txHash, token); }}>
            <label>Settlement transaction hash<input autoComplete="off" value={txHash} onChange={event => setTxHash(event.target.value)} required /></label>
            <label>Recovery key<input type="password" autoComplete="off" value={token} onChange={event => setToken(event.target.value)} required /></label>
            <button className="button button-primary" disabled={busy || !ready}>{busy ? 'Retrieving…' : 'Retrieve paid brief'}</button>
          </form>
        </div>
      </details>
    </section>}
    {message && <p role={error ? 'alert' : retrievalConfirmed ? undefined : 'status'} className={error ? styles.inlineError : styles.inlineStatus}>{message}</p>}
    {retrievalConfirmed && createPortal(
      <div className={styles.successToast}>
        <span className={styles.successToastIcon} aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="m6 12 4 4 8-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <div role="status" aria-live="polite" aria-atomic="true" className={styles.successToastCopy}>
          <strong>Brief recovered</strong>
          <p>Paid brief retrieved and saved with your receipt in this browser.</p>
        </div>
        <button type="button" aria-label="Dismiss retrieval confirmation" className={styles.successToastDismiss} onClick={() => setRetrievalConfirmed(false)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" /></svg>
        </button>
      </div>, document.body,
    )}
  </div>;
}
