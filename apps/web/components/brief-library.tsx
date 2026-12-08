'use client';

import { useEffect, useState, type ChangeEvent } from 'react';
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
  return <article className={`panel ${styles.legacy}`}>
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
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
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
    } catch (cause) { setError(true); setMessage(cause instanceof Error ? cause.message : 'Recovery failed. Keep your recovery key and retry.'); }
    finally { setBusy(false); }
  }
  async function importReceipt(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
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
  return <>
    {purchases.length > 0 && <label className="brief-purchase-picker">Saved purchases<select value={selected} onChange={event => setSelected(event.target.value)}>{purchases.map(p => <option key={p.txHash} value={p.txHash}>{new Date(p.receivedAt).toLocaleString()} · {p.txHash.slice(0, 10)}…{p.txHash.slice(-6)}</option>)}</select></label>}
    {purchase ? <>
      {!receiptOnly && (artifact ? <ResearchReport artifact={artifact} /> : purchase.brief.artifact ? <p role="alert" className={styles.notice}>This saved research artifact has an unsupported format. Preserve your receipt and retrieve the original report from the service.</p> : <LegacyReport brief={purchase.brief} />)}
      <article className={`panel ${styles.receipt}`}>
      <h2>Payment receipt</h2>
      <p>$5 test USDC · Base Sepolia · saved {new Date(purchase.receivedAt).toLocaleString()}</p>
      <dl className={styles.metadata}>
        <div><dt>Settlement transaction</dt><dd className={styles.hash}>{purchase.txHash}</dd></div>
        <div><dt>Buyer</dt><dd className={styles.hash}>{payment?.payer ?? 'Not retained in this legacy receipt'}</dd></div>
        <div><dt>Payment mode</dt><dd>{payment?.mode ?? 'Not stated'}</dd></div>
        {artifact ? <><div><dt>Report revision</dt><dd>{artifact.payload.revision}</dd></div><div><dt>Artifact SHA-256</dt><dd className={styles.hash}>{artifact.artifactHash}</dd></div><div><dt>Order</dt><dd className={styles.hash}>{String(purchase.brief.orderId ?? 'Not stated')}</dd></div></> : <div><dt>Original product</dt><dd>Legacy template; no research hash</dd></div>}
      </dl>
      <p><a href={`https://sepolia.basescan.org/tx/${purchase.txHash}`} target="_blank" rel="noreferrer">View settlement transaction</a></p>
      <div className={styles.receiptActions}><button className="inline-button" disabled={busy || !ready} onClick={() => void recover(purchase.txHash, purchase.recoveryToken)}>Retrieve this brief from service</button>{receiptOnly && <a className="button" href={`/brief/read?txHash=${encodeURIComponent(purchase.txHash)}`}>Read this purchased revision</a>}</div>
      <details><summary>Keep a recovery backup</summary><p>Your receipt and brief stay in this browser after closing the tab. Download a backup before clearing browser data. The recovery key grants access to this paid brief; keep the file private.</p><button className="button" onClick={downloadReceipt}>Download receipt backup</button></details>
      </article>
    </> : <p>No saved purchase in this browser. Recover an existing receipt below, or return to checkout to retry a pending payment.</p>}
    <details className="panel"><summary>Recover using a receipt backup</summary><div className="brief-recovery-form"><label>Receipt backup JSON<input className="recovery-input" type="file" accept="application/json,.json" onChange={event => void importReceipt(event)} disabled={busy || !ready} /><span className={styles.muted}>Choose the private JSON downloaded from this browser (maximum 64 KiB). The file is used only to retrieve this paid receipt; its report content and any URLs are ignored.</span></label><p className={styles.muted}>No file? You can still enter the settlement hash and recovery key manually.</p><form onSubmit={event => { event.preventDefault(); void recover(txHash, token); }}><label>Settlement transaction hash<input className="recovery-input" autoComplete="off" value={txHash} onChange={event => setTxHash(event.target.value)} required /></label><label>Recovery key<input className="recovery-input" type="password" autoComplete="off" value={token} onChange={event => setToken(event.target.value)} required /></label><button className="button button-primary" disabled={busy || !ready}>{busy ? 'Retrieving…' : 'Retrieve paid brief'}</button></form></div></details>
    {message && <p role={error ? 'alert' : 'status'} className={error ? 'checkout-message checkout-error' : 'checkout-message'}>{message}</p>}
  </>;
}
