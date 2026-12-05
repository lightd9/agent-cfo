'use client';
import { useEffect, useState } from 'react';

const API = process.env.NEXT_PUBLIC_AGENT_API_URL ?? 'http://localhost:3001';
const EXPLORER = 'https://sepolia.basescan.org';

type Pos = {
  collateralUsdc: number; debtUsdc: number; reserveUsdc: number; cashUsdc: number;
  ltvBps: number; ltvPct: number; healthFactor: number | null;
  borrowApyPct: number; interestPerDayUsdc: number;
  revenueTotalUsdc: number; spentTodayUsdc: number;
  nav?: { navPriceUsd?: number; updatedAt?: string; multiplier?: number } | null;
  weekendFreeze?: boolean;
};
type Ledger = { id: string; ts: string; type: string; amountUsdc: number; detail: string; txHash: string | null; mode: string };
type Health = { mode: string; chainId: number; testUsdc: string; tNvdac: string | null; testLendingHub: string | null; mirroredNavFeed: string | null };
type StressRow = { dropPct: number; ltvPct?: number; ltvBps?: number; healthFactor?: number | null; action?: string };

async function call(path: string, body?: unknown) {
  const r = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j;
}

const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const shortTx = (h: string) => `${h.slice(0, 8)}…${h.slice(-6)}`;
const fmtTime = (ts: string) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function Page() {
  const [pos, setPos] = useState<Pos | null>(null);
  const [ledger, setLedger] = useState<Ledger[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [stress, setStress] = useState<StressRow[]>([]);
  const [msg, setMsg] = useState('');
  const [msgErr, setMsgErr] = useState(false);
  const [brief, setBrief] = useState('');
  const [challenge, setChallenge] = useState<{ payTo: string; amount: string; network: string } | null>(null);
  const [borrowAmt, setBorrowAmt] = useState(18);
  const [busy, setBusy] = useState('');

  async function refresh() {
    try {
      setHealth(await call('/api/health'));
      setPos(await call('/api/position'));
      const l = await call('/api/ledger');
      setLedger(l.ledger ?? []);
      const rk = await call('/api/risk');
      if (Array.isArray(rk.stress)) setStress(rk.stress);
    } catch (e) { setMsg(String(e)); setMsgErr(true); }
  }
  useEffect(() => { refresh(); const t = setInterval(refresh, 5000); return () => clearInterval(t); }, []);

  async function act(label: string, path: string, body?: unknown) {
    setBusy(label); setMsg(`${label}…`); setMsgErr(false);
    try { await call(path, body); setMsg(`${label} — done`); await refresh(); }
    catch (e) { setMsg(`${label} failed: ${e}`); setMsgErr(true); }
    finally { setBusy(''); }
  }

  async function buyBrief() {
    setBusy('brief'); setMsg('Requesting the $5 brief…'); setMsgErr(false); setChallenge(null);
    try {
      const r1 = await fetch(`${API}/api/brief`, { method: 'POST' });
      const j1 = await r1.json();
      if (r1.status !== 402) { setMsg('Brief did not return 402 — check the agent server'); setMsgErr(true); setBusy(''); return; }
      const accepts = j1.accepts?.[0] ?? {};
      setChallenge({ payTo: accepts.payTo ?? '', amount: accepts.amount ?? '5000000', network: accepts.network ?? 'eip155:84532' });
      if (health?.mode === 'simulation') {
        // Simulation only: the demo token stands in for a real x402 payment.
        setMsg('402 received — settling with the simulation demo token…');
        const r2 = await fetch(`${API}/api/brief`, { method: 'POST', headers: { 'X-Payment': 'demo-payment-proof-sepolia' } });
        const j2 = await r2.json();
        setBrief(JSON.stringify(j2, null, 2));
        setMsg('Brief paid + delivered (simulation) — revenue split applied');
        await refresh();
      } else {
        // Testnet: the payment must be a real x402 settlement. The browser
        // cannot sign it — pay from the terminal, then refresh here.
        setMsg('402 received — this is a real x402 payment request. Pay it from the terminal (below), then press Refresh.');
      }
    } catch (e) { setMsg(`Brief failed: ${e}`); setMsgErr(true); }
    setBusy('');
  }

  const ltv = pos?.ltvPct ?? 0;
  const gaugePct = Math.min(ltv / 70 * 100, 100);
  const gaugeClass = ltv >= 60 ? 'gauge-fill danger' : ltv >= 50 ? 'gauge-fill warn' : 'gauge-fill';
  const isTestnet = health?.mode === 'testnet';
  const navDate = pos?.nav?.updatedAt ? new Date(pos.nav.updatedAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">CFO</div>
            <div>
              <div className="brand-name">Agent CFO</div>
              <div className="brand-sub">Stock-backed working capital · Track 2, Agentic Stock Finance</div>
            </div>
          </div>
          <div className="topbar-right">
            <span className={`pill ${isTestnet ? 'live' : 'sim'}`}><span className="dot" />{isTestnet ? 'LIVE · TESTNET' : 'SIMULATION'}</span>
            <span className="pill">Base Sepolia · 84532</span>
            <span className="pill blue">Deadline Dec 12, 2026</span>
          </div>
        </div>
      </header>

      <main className="page">
        <div className="page-head">
          <div>
            <h1>Treasury overview</h1>
            <p>An AI research agent that earns USDC, holds NVDAc, and borrows against it to pay for compute — without blowing up when the market closes.</p>
          </div>
          <div className="nav-price">
            <div className="lbl">NVDAc · Chainlink NAV</div>
            <div className="val num">{pos?.nav?.navPriceUsd ? usd(pos.nav.navPriceUsd) : '—'}</div>
            <div className="sub">Mainnet feed · updated {navDate} · ×{pos?.nav?.multiplier ?? '—'} multiplier</div>
          </div>
        </div>

        {pos?.weekendFreeze && (
          <div className="banner amber">
            <span className="ic">◷</span>
            <span><strong>Weekend — Chainlink NAV is frozen (24/5 feed).</strong> The price above is Friday&apos;s close. The agent borrows only up to 30% LTV until Monday, shows a shadow DEX price beside the frozen NAV, and de-risks before the freeze.</span>
          </div>
        )}
        {!isTestnet && health && (
          <div className="banner blue">
            <span className="ic">ⓘ</span>
            <span><strong>Simulation mode.</strong> Tx hashes start with <span className="mono">sim-</span> and are not real. Deploy to Sepolia for real transactions — do not use simulation hashes in the Loom.</span>
          </div>
        )}

        {/* KPI row */}
        <section className="kpis">
          <div className="kpi">
            <div className="lbl">Treasury · tNVDAc</div>
            <div className="val num">{pos ? usd(pos.collateralUsdc) : '—'}</div>
            <div className="sub">1.5 tNVDAc posted as collateral in the TestLendingHub</div>
          </div>
          <div className="kpi">
            <div className="lbl">Debt · test USDC</div>
            <div className="val num">{pos ? usd(pos.debtUsdc) : '—'}</div>
            <div className="sub">Borrow APY <b>{pos?.borrowApyPct ?? '—'}%</b> · ~<b>{pos ? usd(pos.interestPerDayUsdc) : '—'}/day</b> interest</div>
          </div>
          <div className="kpi">
            <div className="lbl">Loan-to-value</div>
            <div className="val num">{pos ? `${ltv.toFixed(2)}%` : '—'}</div>
            <div className="gauge-wrap">
              <div className="gauge-track">
                <div className={gaugeClass} style={{ width: `${gaugePct}%` }} />
                {[30, 40, 50, 60].map((t) => <div key={t} className="gauge-tick" style={{ left: `${t / 70 * 100}%` }} />)}
              </div>
              <div className="gauge-labels"><span>0%</span><span><b>30% weekend cap</b></span><span><b>40% agent max</b></span><span>70% hub max</span></div>
            </div>
          </div>
          <div className="kpi accent">
            <div className="lbl">Health factor</div>
            <div className="val num">{pos?.healthFactor ? pos.healthFactor.toFixed(2) : '—'}</div>
            <div className="sub">Above <b>1.00</b> is safe · below 1.00 is liquidatable. Operating reserve <b>{pos ? usd(pos.reserveUsdc) : '—'}</b> · floor $20, never invested.</div>
          </div>
        </section>

        <div className="grid">
          <div>
            {/* Position */}
            <section className="card">
              <h2>Position</h2>
              <p className="hint">Live from the agent server and the Sepolia TestLendingHub. Collateral is priced off the mirrored Chainlink NAV.</p>
              <div className="row"><span className="k">Collateral — tNVDAc</span><span className="v num">{pos ? usd(pos.collateralUsdc) : '—'}<span>1.5 tNVDAc · NAV {pos?.nav?.navPriceUsd ? usd(pos.nav.navPriceUsd) : '—'}</span></span></div>
              <div className="row"><span className="k">Debt — test USDC</span><span className="v num">{pos ? usd(pos.debtUsdc) : '—'}<span>max borrow $500 · agent max LTV 40%</span></span></div>
              <div className="row"><span className="k">Borrowed cash available</span><span className="v num">{pos ? usd(pos.cashUsdc) : '—'}<span>compute spend comes from here, never from the reserve</span></span></div>
              <div className="row"><span className="k">Operating reserve</span><span className="v num">{pos ? usd(pos.reserveUsdc) : '—'}<span>floor $20 · agent cannot invest this</span></span></div>
              <div className="row"><span className="k">Spent today / revenue to date</span><span className="v num">{pos ? `${usd(pos.spentTodayUsdc)} / ${usd(pos.revenueTotalUsdc)}` : '—'}<span>daily spend cap $20 · max single spend $12</span></span></div>

              <h3>Revenue split — every payment</h3>
              <div className="split-bar">
                <div style={{ width: '50%', background: '#0052ff' }} />
                <div style={{ width: '30%', background: '#047857' }} />
                <div style={{ width: '20%', background: '#0c1a2e' }} />
              </div>
              <div className="split-legend">
                <span><i style={{ background: '#0052ff' }} /><b>50%</b> operating reserve</span>
                <span><i style={{ background: '#047857' }} /><b>30%</b> debt repayment</span>
                <span><i style={{ background: '#0c1a2e' }} /><b>20%</b> buy tNVDAc</span>
              </div>
              <p className="hint" style={{ marginTop: 10 }}>$5 brief → $2.50 reserve · $1.50 repay · $1.00 buy tNVDAc. $10 revenue → $5.00 · $3.00 · $2.00.</p>

              <h3>Risk — stress test</h3>
              {stress.length > 0 ? (
                stress.map((s) => (
                  <div className="row" key={s.dropPct}>
                    <span className="k">NVDAc −{s.dropPct}%</span>
                    <span className="v num">LTV {s.ltvPct != null ? `${s.ltvPct.toFixed(1)}%` : s.ltvBps != null ? `${(s.ltvBps / 100).toFixed(1)}%` : '—'}<span>health factor {s.healthFactor != null ? s.healthFactor.toFixed(2) : '—'}</span></span>
                  </div>
                ))
              ) : (
                <p className="hint">NVDAc −10% → LTV ~44% · −20% → 50% · −29% → ~56% (near auto-repay). At 60% LTV the agent auto-repays from the reserve and pauses spending.</p>
              )}
              <p className="hint" style={{ marginTop: 12 }}>Friday de-risk: repay down to 30% LTV before the 24/5 feed freezes for the weekend.</p>
            </section>

            {/* Ledger */}
            <section className="card">
              <h2>Revenue &amp; repayment ledger</h2>
              <p className="hint">Every event, with its transaction hash. Real hashes link to Basescan — simulation hashes are labelled and must not appear in the Loom.</p>
              {ledger.length === 0 ? (
                <p className="empty">No events yet — run step 1 in the demo loop.</p>
              ) : (
                <div className="table-wrap">
                  <table className="ledger">
                    <thead><tr><th>Event</th><th>Amount</th><th>Detail</th><th>Tx hash</th><th>Time</th></tr></thead>
                    <tbody>
                      {ledger.map((e) => {
                        const real = e.txHash?.startsWith('0x');
                        return (
                          <tr key={e.id}>
                            <td><span className={`tag ${e.type}`}>{e.type}</span></td>
                            <td className="num" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{usd(e.amountUsdc)}</td>
                            <td>{e.detail}</td>
                            <td>{e.txHash ? real
                              ? <a className="tx tx-real" href={`${EXPLORER}/tx/${e.txHash}`} target="_blank" rel="noreferrer">{shortTx(e.txHash)} ↗</a>
                              : <span className="tx tx-sim">{e.txHash} · sim</span>
                              : <span style={{ color: 'var(--faint)' }}>—</span>}</td>
                            <td className="num" style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{fmtTime(e.ts)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <div>
            {/* Demo loop */}
            <section className="card">
              <h2>Demo loop</h2>
              <p className="hint">Run in order — this is the Loom script. Each step writes to the ledger with its tx hash.</p>

              <div className="step">
                <div className="step-n">1</div>
                <div style={{ flex: 1 }}>
                  <h4>Earn — sell a $5 research brief</h4>
                  <p>Customer pays $5 test USDC via x402 (v2, Base Sepolia). Revenue splits 50 / 30 / 20 automatically.</p>
                  <button className="btn" disabled={busy === 'brief'} onClick={buyBrief}>Request $5 brief</button>
                  {challenge && !isTestnet && <div className="challenge">402 — payment required. Simulation: settling with the demo token.</div>}
                  {challenge && isTestnet && (
                    <div className="challenge">
                      <b>402 — payment required.</b><br />
                      Pay <b>$5 test USDC</b> on <b>{challenge.network}</b> to <span className="mono">{challenge.payTo}</span>.<br />
                      From the repo root, in a terminal:
                      <div className="codebox">PAYER_PRIVATE_KEY=0x…your key…{'\n'}X402_PAY_TO_ADDRESS={challenge.payTo}{'\n'}node scripts/pay-brief.mjs</div>
                      Then press Refresh below — the brief and its settlement hash appear in the ledger.
                    </div>
                  )}
                  {brief && <div className="codebox">{brief}</div>}
                </div>
              </div>

              <div className="step">
                <div className="step-n">2</div>
                <div style={{ flex: 1 }}>
                  <h4>Borrow — working capital</h4>
                  <p>Borrow USDC against the tNVDAc. Weekend cap 30% LTV · weekday cap 40% · hub max 70%. Hub liquidity is 20 USDC right now — top it up to 100 for a $60 borrow.</p>
                  <div className="amount-row">
                    <span style={{ fontSize: 13, color: 'var(--muted)' }}>$</span>
                    <input className="input num" type="number" min={1} max={60} value={borrowAmt} onChange={(e) => setBorrowAmt(Number(e.target.value))} />
                    <button className="btn dark" disabled={!!busy} onClick={() => act(`Borrow $${borrowAmt}`, '/api/borrow', { amountUsdc: borrowAmt })}>Borrow USDC</button>
                  </div>
                </div>
              </div>

              <div className="step">
                <div className="step-n">3</div>
                <div style={{ flex: 1 }}>
                  <h4>Spend — pay the $12 compute bill</h4>
                  <p>Paid from borrowed cash. The operating reserve is untouched.</p>
                  <button className="btn dark" disabled={!!busy} onClick={() => act('Pay $12 compute', '/api/spend', { amountUsdc: 12, category: 'compute' })}>Pay $12 compute</button>
                </div>
              </div>

              <div className="step">
                <div className="step-n">4</div>
                <div style={{ flex: 1 }}>
                  <h4>Earn — $10 revenue arrives</h4>
                  <p>Split $5.00 reserve · $3.00 repay debt · $2.00 buy tNVDAc. Watch the debt fall.</p>
                  <button className="btn dark" disabled={!!busy} onClick={() => act('Earn $10 revenue', '/api/earn', { amountUsdc: 10 })}>Record $10 revenue</button>
                </div>
              </div>

              <div className="step">
                <div className="step-n">5</div>
                <div style={{ flex: 1 }}>
                  <h4>Stress — NVDAc drops 15%</h4>
                  <p>Collateral falls, LTV rises. The agent warns, pauses spending, and auto-repays from the reserve at 60% LTV.</p>
                  <button className="btn amber" disabled={!!busy} onClick={() => act('Simulate NVDAc -15%', '/api/simulate-drop', { dropPct: 15 })}>Simulate −15% drop</button>
                </div>
              </div>

              <div className="step">
                <div className="step-n">6</div>
                <div style={{ flex: 1 }}>
                  <h4>Friday de-risk</h4>
                  <p>Repay down to 30% LTV before the 24/5 feed freezes for the weekend.</p>
                  <button className="btn amber" disabled={!!busy} onClick={() => act('Friday de-risk', '/api/friday-derisk', {})}>De-risk to 30%</button>
                </div>
              </div>

              <button className="btn ghost" style={{ marginTop: 14 }} onClick={refresh}>Refresh</button>
              <p className={`status ${msgErr ? 'err' : ''}`}>{msg}</p>
            </section>

            {/* Mandate */}
            <section className="card">
              <h2>Mandate</h2>
              <p className="hint">Set by the user. The agent cannot change it, withdraw collateral, or borrow above its limits.</p>
              <div className="chips">
                <span className="chip">Max borrow <b>$500</b></span>
                <span className="chip">Max LTV <b>40%</b></span>
                <span className="chip">Weekend cap <b>30%</b></span>
                <span className="chip">Warn <b>50%</b></span>
                <span className="chip">Auto-repay <b>60%</b></span>
                <span className="chip">Reserve floor <b>$20</b></span>
                <span className="chip">Daily spend <b>$20</b></span>
                <span className="chip">Never withdraw collateral</span>
              </div>
              <h3>Contracts — Base Sepolia</h3>
              <p className="hint" style={{ marginBottom: 6 }}>tNVDAc <a className="mono" href={`${EXPLORER}/address/${health?.tNvdac ?? ''}`} target="_blank" rel="noreferrer">{health?.tNvdac ?? '—'}</a></p>
              <p className="hint" style={{ marginBottom: 6 }}>TestLendingHub <a className="mono" href={`${EXPLORER}/address/${health?.testLendingHub ?? ''}`} target="_blank" rel="noreferrer">{health?.testLendingHub ?? '—'}</a></p>
              <p className="hint" style={{ marginBottom: 0 }}>MirroredNavFeed <a className="mono" href={`${EXPLORER}/address/${health?.mirroredNavFeed ?? ''}`} target="_blank" rel="noreferrer">{health?.mirroredNavFeed ?? '—'}</a></p>
            </section>
          </div>
        </div>

        <p className="footer">
          Agent CFO · Base Builder Quest — Stocks Maxxing Season · Track 2: Agentic Stock Finance<br />
          Eligible jurisdictions only, no US trading. This tool is not financial advice. No voting rights. Test tokens are not securities.
        </p>
      </main>
    </>
  );
}
