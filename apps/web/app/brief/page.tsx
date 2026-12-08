'use client';

import { useEffect, useState } from 'react';
import BriefCheckout from '../BriefCheckout';
import ResearchReport, { asResearchArtifact, researchDate } from '../../components/research-report';
import GeometricBackground from '../../components/ui/geometric-background';
import ResearchNavigation from '../../components/research-navigation';
import type { ResearchArtifact, ResearchOfferProvenance } from '../../../agent/src/research/contract';
import styles from './research.module.css';

type PublicOffer = {
  artifactId: string;
  artifactHash: string;
  evidenceCheckedAt: string;
  provenance: ResearchOfferProvenance;
};

/** Presentation metadata only; the machine buyer validates the signed purchase terms. */
function publicOffer(value: unknown): PublicOffer | null {
  const offer = value as PublicOffer;
  if (!offer || !/^[a-f0-9]{64}$/.test(offer.artifactHash ?? '')
    || offer.artifactId !== `nvda-${offer.artifactHash}`
    || typeof offer.evidenceCheckedAt !== 'string' || !Number.isFinite(Date.parse(offer.evidenceCheckedAt))
    || typeof offer.provenance?.label !== 'string') return null;
  const p = offer.provenance;
  if (p.mode === 'model-generated' && p.generationMethod === 'openai' && p.freshness === 'current-discovery-check') return offer;
  // Keep the server's fixed demo pin here without importing its Node-only validator.
  if (p.mode === 'reviewed-reference-demo' && p.generationMethod === 'reference-reviewed' && p.freshness === 'dated-fixed-snapshot'
    && offer.artifactHash === 'df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68') return offer;
  return null;
}

export default function BuyerPage() {
  const [health, setHealth] = useState<any>(null);
  const [sample, setSample] = useState<ResearchArtifact | null>(null);
  const [savedSample, setSavedSample] = useState(false);
  const [saleAvailable, setSaleAvailable] = useState(false);
  const [offer, setOffer] = useState<PublicOffer | null>(null);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState('');
  const [sampleError, setSampleError] = useState('');
  async function connect() {
    setLoading(true); setHealth(null); setSaleAvailable(false); setOffer(null); setConnectionError(''); setSampleError('');
    const results = await Promise.allSettled([
      fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(20_000) }).then(async response => {
        if (!response.ok) throw new Error('Live service unavailable. New sales and service retrieval are paused. Saved receipts stay in this browser.');
        const result = await response.json();
        if (result.apiVersion !== 2) throw new Error('Research service needs an update. New payments are paused.');
        return result;
      }),
      fetch('/api/brief/sample', { cache: 'no-store', signal: AbortSignal.timeout(20_000) }).then(async response => {
        if (!response.ok) throw new Error('The checked public sample is currently unavailable. No current company figures are asserted here.');
        const result = await response.json();
        const artifact = asResearchArtifact(result.sample);
        if (!artifact) throw new Error('The public sample has an unsupported format. No payment is requested.');
        // The public sample must not wait for the independent health request.
        setSample(artifact); setSavedSample(result.sampleSource === 'saved-reference');
        const currentOffer = result.sampleSource === 'saved-reference' ? null : publicOffer(result.offer);
        setOffer(currentOffer); setSaleAvailable(result.saleAvailable === true && currentOffer !== null);
        return artifact;
      }),
    ]);
    if (results[0].status === 'fulfilled') setHealth(results[0].value);
    else { setHealth(null); setConnectionError(results[0].reason instanceof Error ? results[0].reason.message : 'Unable to connect to the service.'); }
    if (results[1].status === 'rejected') { setSample(null); setSavedSample(false); setSaleAvailable(false); setOffer(null); setSampleError(results[1].reason instanceof Error ? results[1].reason.message : 'Public sample unavailable.'); }
    setLoading(false);
  }
  useEffect(() => { void connect(); }, []);
  const available = saleAvailable && health?.mode === 'testnet';
  const referenceDemo = available && offer?.provenance.mode === 'reviewed-reference-demo';
  return <main className={styles.page}>
    <GeometricBackground className={styles.geometry} />
    <ResearchNavigation active="checkout" />
    <header className={styles.hero}>
      <div className={styles.heroCopy}>
        <p className={styles.eyebrow}>RESEARCH FOR AUTONOMOUS AGENTS</p>
        <h1>NVDA <em>research brief</em></h1>
        <p className={styles.heroDescription}>A source-checked look at NVIDIA&apos;s results and risks. Review the brief, then let a bounded buyer save the exact revision and receipt.</p>
        <p className={styles.heroNote}>Educational research · no trading authority</p>
      </div>
      <aside className={styles.offerCard} aria-label="Brief offer">
        <p className={styles.eyebrow}>ONE RESEARCH REVISION</p>
        <p className={styles.price}><span className={styles.coin} aria-hidden="true">$</span><strong>5</strong><span>test USDC</span></p>
        <div className={styles.offerMeta}><span>Base Sepolia</span><span aria-hidden="true">·</span><span>x402 delivery</span></div>
        <a className={styles.offerAction} href="#machine-buyer">See how the agent buys <span aria-hidden="true">↓</span></a>
      </aside>
    </header>
    <ol className={styles.purchaseFlow} aria-label="How the brief works">
      <li><span>01</span><div><strong>Review</strong><small>Figures, sources, risks</small></div></li>
      <li><span className={styles.flowCoin} aria-hidden="true">$</span><div><strong>Pay once</strong><small>5 test USDC · one revision</small></div></li>
      <li><span>03</span><div><strong>Read &amp; retain</strong><small>Report and receipt saved</small></div></li>
    </ol>
    <section className={styles.reportSection} aria-labelledby="preview-methodology">
      <div className={styles.sectionHeading}>
        <div><p className={styles.eyebrow}>REPORT PREVIEW</p><h2 id="preview-methodology">See the evidence</h2></div>
        <p className={styles.sectionIntro}>Key figures, cited reasoning, risks and the exact reporting period.</p>
      </div>
      <p role="status" className={styles.inlineStatus}>{loading ? (sample ? 'Checking live service. The sample is ready to read.' : 'Loading the checked sample…') : connectionError || (available ? (referenceDemo ? `Dated reference available for machine purchase · Evidence checked ${researchDate(offer.evidenceCheckedAt)}` : 'A prepared research revision is available for machine purchase.') : 'New sales are unavailable. Existing purchase recovery needs the live service.')}</p>
      {sample && savedSample && <p className={styles.inlineStatus}>Saved checked sample · {researchDate(sample.payload.evidenceCheckedAt)}. Dates and figures are from this snapshot; it does not confirm live service or sale availability.</p>}
      {sampleError && <p role="alert" className={styles.inlineError}>{sampleError}</p>}
      {(connectionError || sampleError) && <button disabled={loading} onClick={() => void connect()}>{loading ? 'Checking…' : 'Retry research connection'}</button>}
      {sample && <ResearchReport artifact={sample} sample preview />}
    </section>
    <section className={styles.panel} aria-labelledby="recorded-purchase">
      <p className={styles.eyebrow}>7 December 2026 · Historical testnet demonstration</p>
      <h2 id="recorded-purchase">Recorded machine purchase</h2>
      <p>A configured buyer paid once, received this fixed research revision and produced a cited monitoring memo.</p>
      <details className={styles.secondaryDetails}><summary>View transaction evidence and seller outcomes</summary>
      <p className={styles.inlineStatus}>Precomputed reviewed reference · Evidence checked 7 December 2026 at 12:36 UTC · Reported quarter ended 25 October 2026. No runtime model generation or current disclosure refresh is claimed. This configured participant does not establish customer demand.</p>
      <nav className={styles.navigation} aria-label="Recorded purchase evidence">
        <a href="/evidence/hosted-reference-purchase-2026-12-07.json">Purchase and recovery record (JSON)</a>
        <a href="/evidence/hosted-monitoring-memo-2026-12-07.md">Consumed monitoring memo (Markdown)</a>
        <a href="https://sepolia.basescan.org/tx/0xfe21e0c6a8dc65e736927fe7e724ffbab44a9d6390aad7f3fa38e60ed86e3da1" target="_blank" rel="noopener noreferrer">5 test USDC payment ↗</a>
      </nav>
      <p><strong>Seller outcome:</strong> 2.50 test USDC earmarked for reserve, 1.50 repaid, 1 spent on test stock, then the purchased stock supplied as collateral. The execution record attributes these actions to the bounded worker; onchain receipts confirm the amounts and outcomes. The worker was paused for backup/restore after completion.</p>
      <nav className={styles.navigation} aria-label="Recorded treasury receipts">
        <a href="https://sepolia.basescan.org/tx/0x13015a9b54bb66021da9b4bdacc72231871eaa0ce508b9954b9891f32482b960" target="_blank" rel="noopener noreferrer">1.50 test USDC repayment ↗</a>
        <a href="https://sepolia.basescan.org/tx/0x660cc7408c6404f0c433cc2c1701b966907b0bbb500b75dc413ed522900cb9bb" target="_blank" rel="noopener noreferrer">1 test USDC stock purchase ↗</a>
        <a href="https://sepolia.basescan.org/tx/0xacccc555f5e8662d9f1e14c4116aa5be767844fc93428b2a56c9baaaee536477" target="_blank" rel="noopener noreferrer">Purchased stock supplied ↗</a>
      </nav>
      <details><summary>Exact consumed report and recovery</summary><p>Revision: <code>nvda-reference-2026-12-07</code></p><p>Consumed report SHA-256:</p><code className={styles.hash}>df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68</code><p>Hosted restart and a verified backup restore preserved the same report and original payment. Recovery used the original authorization without another charge. Private receipt and retrieval credentials are excluded from this public record.</p></details>
      </details>
    </section>
    <section className={styles.panel} aria-labelledby="machine-buyer">
      <p className={styles.eyebrow}>Primary purchase flow</p>
      <h2 id="machine-buyer">Give your agent one bounded task</h2>
      <p><strong>Produce a monitoring memo from the purchased report.</strong> The buyer saves the exact revision, receipt and cited checklist.</p>
      <details className={styles.secondaryDetails}><summary>How the configured machine buyer works</summary>
      <ol className={styles.steps}>
        <li>From the repository, configure a separate funded buyer locally: <code>PAYER_PRIVATE_KEY</code>, the independently checked seller <code>X402_PAY_TO_ADDRESS</code> and <code>AGENT_API_URL</code>. Use a private environment file; no key belongs in the browser or a shared transcript.</li>
        <li>Run the command. It validates the fixed price, network, asset, recipient and artifact commitment, then saves its signed request before submitting payment.</li>
        <li>Inspect <code>purchased-report.json</code> and <code>monitoring-memo.md</code> in the private task directory. The execution log records the consumed report hash and confirmed settlement.</li>
      </ol>
      <pre className={styles.command}><code>node --env-file-if-exists=.private/buyer.env --import tsx scripts/buyer-agent.mjs</code></pre>
      <details open={referenceDemo}><summary>Explicitly accept the dated reference demo</summary><p>Use this option only to buy the declared fixed reference snapshot. It does not enable live model generation or refresh the source dates. Payment still uses real Circle test USDC on Base Sepolia.</p><pre className={styles.command}><code>node --env-file-if-exists=.private/buyer.env --import tsx scripts/buyer-agent.mjs --allow-reference-demo</code></pre></details>
      <p className={styles.muted}>Retries use the same task directory and original authorization. They do not authorize a replacement purchase while settlement is uncertain.</p>
      <details><summary>Verify recovery without authorizing another payment</summary><pre className={styles.command}><code>node --env-file-if-exists=.private/buyer.env --import tsx scripts/buyer-agent.mjs --recover-only --verify-recovery</code></pre><p>The original report identity and hash must match after recovery. Keep signed requests and receipt capabilities private.</p></details>
      <p className={styles.muted}>This is a configured test participant, not evidence of customer demand. Report writing and buyer synthesis do not have access to treasury signers.</p>
      </details>
    </section>
    <section className={`${styles.panel} ${styles.scopePanel}`} aria-labelledby="buyer-scope"><details className={styles.secondaryDetails}><summary id="buyer-scope">Product coverage and boundaries</summary><p>One NVIDIA company brief, one 5-test-USDC price. Other stocks, unsupported price targets, portfolio instructions and trade execution are outside this product and are refused before payment.</p><p>Prepared report revisions are reused until deliberately refreshed or withdrawn. Research generation is not performed after your payment. The deterministic CFO manages confirmed earned proceeds separately from report delivery.</p><p className={styles.muted}>The treasury&apos;s 40% cap is debt-to-collateral LTV. It is not a portfolio concentration rule.</p></details></section>
    <section className={`${styles.panel} ${styles.scopePanel}`} aria-labelledby="browser-recovery"><details className={styles.secondaryDetails}><summary id="browser-recovery">Restore a previous browser purchase</summary><BriefCheckout prohibitedPayers={[health?.operatorWallet, health?.ownerWallet].filter(value => typeof value === 'string')} testnet={health?.mode === 'testnet'} ready={health?.apiVersion === 2 && !!health?.testnetConfigured} allowNewPurchases={false} onDelivered={result => {
      const hash = (result.payment as { txHash: string }).txHash;
      window.location.assign(`/brief/read?txHash=${encodeURIComponent(hash)}`);
    }} /></details></section>
  </main>;
}
