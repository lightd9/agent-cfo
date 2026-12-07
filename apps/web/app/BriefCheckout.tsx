'use client';

import { useEffect, useRef, useState } from 'react';
import { signBriefPayment, validateBriefBuyer, validateBriefTerms, type BriefTerms, type WalletProvider } from '../lib/brief-payment';
import { PENDING_PAYMENT_KEY as STORAGE_KEY, clearPendingBriefPayment, readPendingBriefPayment, recordBriefPurchase, reconcileBriefPayment, withBriefPaymentLock, type SavedPayment } from '../lib/brief-recovery';


export default function BriefCheckout({ testnet, ready, onDelivered, prohibitedPayers = [], allowNewPurchases = false }: {
  testnet: boolean;
  ready: boolean;
  onDelivered: (brief: Record<string, unknown>) => void;
  prohibitedPayers?: readonly string[];
  allowNewPurchases?: boolean;
}) {
  const [buyer, setBuyer] = useState('');
  const [clock, setClock] = useState(Date.now());
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const [terms, setTerms] = useState<BriefTerms | null>(null);
  const [pending, setPending] = useState<SavedPayment | null>(null);
  const [receipt, setReceipt] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if(error && message) errorMessage.current?.focus(); }, [error,message]);
  const [recoveryBlocked, setRecoveryBlocked] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    function synchronize() {
      try {
        const saved = readPendingBriefPayment(localStorage);
        setPending(saved);
        setExpiresAt(null);
        setReceipt(saved?.txHash ?? '');
        if (!saved) { setTerms(null); setBuyer(''); return; }
        try {
          const expiry = Number(JSON.parse(atob(saved.header)).payload.authorization.validBefore) * 1000;
          if (Number.isFinite(expiry)) setExpiresAt(expiry);
        } catch { /* Existing recovery still remains available. */ }
        setMessage('A previous payment needs recovery. Retry it before authorizing another payment.');
      } catch { setRecoveryBlocked(true); setError(true); setMessage('Saved payment recovery data could not be read. Check the original buyer receipt before starting another payment.'); }
      finally { setLoaded(true); }
    }
    synchronize();
    const onStorage = (event: StorageEvent) => { if (event.key === STORAGE_KEY || event.key === null) synchronize(); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  async function requestTerms() {
    if (!loaded || pending || recoveryBlocked || submitting.current) return;
    setBusy(true); setError(false);
    try {
      const response = await fetch('/api/brief', { method: 'POST' });
      const result = await response.json();
      if (response.status !== 402) throw new Error(result.error ?? 'Payment terms are unavailable.');
      const offered = result.accepts?.[0];
      validateBriefTerms(offered);
      setTerms(offered); setBuyer('');
      setMessage(testnet ? 'Confirm a $5 test-USDC authorization in a separate buyer wallet. No mainnet funds move.' : 'Simulation preview. Live wallet payments require a configured Base Sepolia service.');
    } catch (cause) { setError(true); setMessage(cause instanceof Error ? cause.message : 'Could not request the brief.'); }
    finally { setBusy(false); }
  }

  async function submit(saved: SavedPayment, transaction?: string) {
    const response = await fetch('/api/brief', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Payment': saved.header,
        ...(transaction ? { 'X-Settlement-Transaction': transaction } : {}) }, body: '{}',
    });
    const result = await response.json();
    if (typeof result.txHash === 'string') {
      const updated = { ...saved, txHash: result.txHash };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      setPending(updated); setReceipt(result.txHash);
    }
    if (!response.ok) throw new Error(result.error ?? result.reason ?? 'Payment not confirmed. Keep the original request for recovery.');
    deliver(result, saved.header);
  }

  function deliver(result: Record<string, unknown>, originalHeader: string) {
    // Receipt credentials and brief survive tab closure; failed storage preserves the signed request.
    recordBriefPurchase(localStorage, result);
    onDelivered(result);
    clearPendingBriefPayment(localStorage, originalHeader);
    setPending(readPendingBriefPayment(localStorage)); setTerms(null); setReceipt(''); setExpiresAt(null);
    setMessage('Payment confirmed. Your brief and recovery receipt are saved in this browser.');
  }

  async function reconcile() {
    if (!pending || !ready || submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(false); setMessage('Checking the expired authorization and original settlement…');
    try {
      await withBriefPaymentLock(async () => {
      const current = readPendingBriefPayment(localStorage);
      if (!current || current.header !== pending.header) throw new Error('Payment recovery changed in another tab. Refresh checkout before retrying.');
      const result = await reconcileBriefPayment(current.header);
      if (result.status === 'delivered') deliver(result.brief, current.header);
      else {
        // Only a positive proof from the service can release the original pending authorization.
        if (!clearPendingBriefPayment(localStorage, current.header)) throw new Error('Another payment still needs recovery. Refresh checkout to review it.');
        setPending(null); setTerms(null); setReceipt(''); setExpiresAt(null);
        setMessage('The service verified that the expired authorization was unused and has no unresolved settlement. You can request a new payment.');
      }
      });
    } catch (cause) { setError(true); setMessage(cause instanceof Error ? cause.message : 'Payment is unresolved. Keep the original request for recovery.'); }
    finally { submitting.current = false; setBusy(false); }
  }

  async function pay() {
    if (!loaded || !terms || pending || !testnet || !ready || recoveryBlocked || submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(false); setMessage('Waiting for buyer wallet approval…');
    try {
      await withBriefPaymentLock(async () => {
      const current = readPendingBriefPayment(localStorage);
      if (current) { setPending(current); throw new Error('An original payment in this browser needs recovery before another authorization.'); }
      // Confirm browser recovery storage is available before asking for a signature.
      localStorage.setItem('agent-cfo:storage-check', 'ok');
      localStorage.removeItem('agent-cfo:storage-check');
      const wallet = (window as unknown as { ethereum?: WalletProvider }).ethereum;
      if (!wallet) throw new Error('Open this page in a browser with an Ethereum wallet such as MetaMask.');
      if (!buyer) throw new Error('Connect and review the buyer wallet first.');
      const header = await signBriefPayment(terms, wallet, buyer, prohibitedPayers);
      const authorization = JSON.parse(atob(header)).payload.authorization;
      setExpiresAt(Number(authorization.validBefore) * 1000);
      const saved = { header, createdAt: new Date().toISOString() };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
      setPending(saved); setMessage('Verifying and settling on Base Sepolia…');
      await submit(saved);
      });
    } catch (cause) { setError(true); setMessage(cause instanceof Error ? cause.message : 'Payment was not completed.'); }
    finally { submitting.current = false; setBusy(false); }
  }

  async function recover() {
    if (!pending || !ready || submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(false); setMessage('Recovering the original payment…');
    try {
      await withBriefPaymentLock(async () => {
      const current = readPendingBriefPayment(localStorage);
      if (!current || current.header !== pending.header) throw new Error('Payment recovery changed in another tab. Refresh checkout before retrying.');
      if (receipt && !/^0x[0-9a-fA-F]{64}$/.test(receipt.trim())) throw new Error('Enter the complete Sepolia transaction hash.');
      await submit(current, receipt.trim() || current.txHash);
      });
    } catch (cause) { setError(true); setMessage(cause instanceof Error ? cause.message : 'Recovery is still pending.'); }
    finally { submitting.current = false; setBusy(false); }
  }

  return <div className="brief-checkout">
    {!ready && <p role="status">Checkout is unavailable until a compatible, configured Base Sepolia service is connected. Your saved payment remains available for recovery when connection returns.</p>}
    {!pending && !terms && (allowNewPurchases ? <button className="button button-primary full-button" disabled={!loaded || busy || recoveryBlocked || !ready || !testnet} onClick={requestTerms}>{busy ? 'Preparing payment…' : !testnet ? 'Checkout requires testnet mode' : 'Request paid brief'} <span>↗</span></button> : <p>New purchases use the machine buyer command below. Browser checkout is awaiting real wallet verification. Existing browser receipts and pending payments remain recoverable.</p>)}
    {terms && !pending && <div className="challenge-box">
      <strong>$5 Circle test USDC · Base Sepolia</strong>
      <span>Recipient <code>{terms.payTo}</code></span>
      <span>Buyer wallet: <code>{buyer || 'Not selected'}</code></span>
      <button className="inline-button" disabled={busy} onClick={async () => { try { const wallet = (window as unknown as {ethereum?: WalletProvider}).ethereum; if (!wallet) throw new Error('No Ethereum wallet found.'); const accounts = await wallet.request({method:'eth_requestAccounts'}); validateBriefBuyer(accounts?.[0] ?? '', terms.payTo, prohibitedPayers); setBuyer(accounts[0]); } catch (cause) { setBuyer(''); setError(true); setMessage(cause instanceof Error ? cause.message : 'Select a separate buyer wallet.'); } }}>Connect buyer wallet for review</button>
      <button className="inline-button" disabled={busy} onClick={requestTerms}>Refresh payment terms</button>
      <span>A one-time authorization expires five minutes after it is created for signing. Your private key stays in your wallet.</span>
      <button className="button button-primary full-button" disabled={busy || !buyer || !testnet || !ready} onClick={pay}>{busy ? 'Confirming payment…' : 'Pay $5 test USDC with wallet'} <span>→</span></button>
    </div>}
    {pending && <div className="challenge-box">
      <strong>Recover the original payment</strong>
      {expiresAt && <span>Authorization {clock < expiresAt ? `expires in ${Math.ceil((expiresAt - clock) / 1000)} seconds` : 'expired; reconcile the original payment before requesting new terms'}.</span>}
      <span>The signed request is saved in this browser. Retry it to retrieve the original brief. This does not authorize another payment.</span>
      <label>Settlement transaction hash (if requested)<input className="recovery-input" value={receipt} placeholder="0x…" onChange={event => setReceipt(event.target.value)} /></label>
      <button className="button button-dark full-button" disabled={busy || !ready} onClick={recover}>{busy ? 'Checking original receipt…' : 'Retry original payment'}</button>
      {(expiresAt === null || clock >= expiresAt) && <button className="button full-button" disabled={busy || !ready} onClick={() => void reconcile()}>Reconcile expired authorization</button>}
      {(expiresAt === null || clock >= expiresAt) && <span>A new payment becomes available only after the service verifies that this expired authorization was never used and no settlement is unresolved.</span>}
    </div>}
    <p><a href="/brief/receipt">Saved receipts and paid brief recovery</a></p>
    {message && <p ref={errorMessage} tabIndex={-1} className={error ? 'checkout-message checkout-error' : 'checkout-message'} role={error ? 'alert' : 'status'}>{message}</p>}
  </div>;
}
