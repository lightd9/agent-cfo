// Configured demonstration buyer: one bounded purchase, then a cited monitoring memo.
// Run with --import tsx. Credentials and signed requests never enter the execution log.
import { createRequire } from 'node:module';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { assertLivePaymentHealth, assertLivePaymentTerms } from './lib/payment-safety.mjs';
import { ensurePrivateDirectory, writePrivateFile } from './lib/private-files.mjs';
import { parseBriefOrder, validateBriefOrderPayment } from '../apps/agent/src/brief-orders.ts';
import { canonicalJson, REFERENCE_DEMO_ARTIFACT_HASH, REFERENCE_DEMO_DISCLOSURE, researchOfferProvenance, validateArtifact } from '../apps/agent/src/research/contract.ts';

const require = createRequire(new URL('../apps/agent/package.json', import.meta.url));
const { createPublicClient, http, recoverTypedDataAddress } = require('viem');
const { privateKeyToAccount } = require('viem/accounts');
const USDC = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
const NETWORK = 'eip155:84532';
const AMOUNT = '5000000';
const TASK = 'Produce an NVDA monitoring memo from the purchased research.';
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const TX = /^0x[0-9a-fA-F]{64}$/;
const TRANSFER_TYPES = { TransferWithAuthorization: [
  { name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
  { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
] };
const DOMAIN = { name: 'USDC', version: '2', chainId: 84532, verifyingContract: USDC };
function check(condition, message) { if (!condition) throw new Error(message); }
function sameAddress(a, b) { return typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase(); }
function loopback(url) { return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname); }

export function safeApiUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Set AGENT_API_URL to a valid HTTPS API URL or a local HTTP URL.'); }
  check(!url.username && !url.password && !url.search && !url.hash, 'API URL must not contain credentials, a query or a fragment.');
  check(url.protocol === 'https:' || (url.protocol === 'http:' && loopback(url)), 'Remote buyer traffic requires HTTPS.');
  return url.href.replace(/\/$/, '');
}

function resourceUrl(accepted, api, expected) {
  const actual = safeApiUrl(accepted.resource ?? `${api}/api/brief`);
  const wanted = safeApiUrl(expected ?? `${api}/api/brief`);
  const a = new URL(actual); const b = new URL(wanted);
  check(actual === wanted || (loopback(a) && loopback(b) && a.protocol === b.protocol && a.port === b.port && a.pathname === b.pathname),
    'Offer resource URL differs from this API. Set X402_RESOURCE_URL explicitly only after checking the public endpoint. Nothing was signed.');
  return actual;
}

function validateResearchAcceptance(provenance, artifactHash, allowReferenceDemo) {
  check(provenance && typeof provenance === 'object' && !Array.isArray(provenance)
    && typeof provenance.label === 'string' && provenance.label.trim().length > 0 && provenance.label.length <= 2000,
  'Research offer must disclose its writing method and freshness. Nothing was signed.');
  const referenceDemo = provenance.mode === 'reviewed-reference-demo';
  if (referenceDemo || artifactHash === REFERENCE_DEMO_ARTIFACT_HASH) {
    check(referenceDemo && artifactHash === REFERENCE_DEMO_ARTIFACT_HASH
      && provenance.generationMethod === 'reference-reviewed' && provenance.freshness === 'dated-fixed-snapshot'
      && provenance.label === REFERENCE_DEMO_DISCLOSURE,
    'Reference demo terms must identify the exact pinned, dated source-checked report without claiming model generation. Nothing was signed.');
    check(allowReferenceDemo === true,
      'This offer is a precomputed reference demo. Use --allow-reference-demo only to accept its disclosed fixed snapshot; no model generation is claimed. Nothing was signed.');
  } else check(provenance.mode === 'model-generated' && provenance.generationMethod === 'openai'
    && provenance.freshness === 'current-discovery-check', 'Unsupported research offer provenance. Nothing was signed.');
  return { mode: provenance.mode, generationMethod: provenance.generationMethod, label: provenance.label, freshness: provenance.freshness };
}

function savedResearchAcceptance(saved) {
  // Outboxes created before provenance metadata existed retain their original
  // OpenAI-only recovery path. They can never authorize the reference exception.
  if (saved.researchAcceptance === undefined) {
    check(saved.order.artifactHash !== REFERENCE_DEMO_ARTIFACT_HASH,
      'Reference demo recovery requires its original saved provenance acceptance. Preserve the request; no replacement was signed.');
    return { allowReferenceDemo: false, provenance: null };
  }
  const acceptance = saved.researchAcceptance;
  check(acceptance && typeof acceptance === 'object' && acceptance.artifactHash === saved.order.artifactHash
    && typeof acceptance.allowReferenceDemo === 'boolean', 'Saved research acceptance differs from the original artifact. Preserve the request; no replacement was signed.');
  const provenance = validateResearchAcceptance(acceptance.provenance, acceptance.artifactHash, acceptance.allowReferenceDemo);
  check(acceptance.allowReferenceDemo === (provenance.mode === 'reviewed-reference-demo'),
    'Saved reference-demo acceptance is inconsistent. Preserve the request; no replacement was signed.');
  return { allowReferenceDemo: acceptance.allowReferenceDemo, provenance };
}

/** Validate the unsigned offer, then rederive its signed nonce commitment locally. */
export function validateBuyerOffer(offer, { recipient, payer, health, api, expectedResource, allowReferenceDemo = false, now = new Date() }) {
  const accepted = assertLivePaymentTerms(offer, recipient, payer,
    [health.ownerWallet, health.operatorWallet, health.agentWallet, health.treasuryAddress].filter(Boolean));
  check(offer.accepts.length === 1, 'Exactly one fixed-price payment option is supported. Nothing was signed.');
  check(accepted.maxAmountRequired === undefined || accepted.maxAmountRequired === AMOUNT, 'Conflicting payment amount. Nothing was signed.');
  check(accepted.extra?.name === 'USDC' && accepted.extra?.version === '2', 'Unsupported USDC signing domain. Nothing was signed.');
  check(Number.isInteger(accepted.maxTimeoutSeconds) && accepted.maxTimeoutSeconds >= 15 && accepted.maxTimeoutSeconds <= 300,
    'Unsupported authorization timeout. Nothing was signed.');
  const order = parseBriefOrder(offer.order);
  check(sameAddress(order.payer, payer) && sameAddress(order.recipient, recipient), 'Offer order has a different buyer or recipient. Nothing was signed.');
  check(offer.artifact?.artifactId === order.artifactId && offer.artifact?.artifactHash === order.artifactHash,
    'Advertised artifact does not match the committed order. Nothing was signed.');
  check(order.artifactId === `nvda-${order.artifactHash}`, 'Unsupported artifact identity. Nothing was signed.');
  check(Date.parse(order.createdAt) <= now.getTime() && Date.parse(order.expiresAt) - now.getTime() >= 15_000,
    'Order is not yet valid or leaves too little time to authorize safely. Nothing was signed.');
  const provenance = validateResearchAcceptance(offer.artifact.provenance, order.artifactHash, allowReferenceDemo);
  const resource = resourceUrl(accepted, api, expectedResource);
  return { accepted, order, resource, provenance };
}

function typedMessage(authorization) {
  return { ...authorization, value: BigInt(authorization.value), validAfter: BigInt(authorization.validAfter), validBefore: BigInt(authorization.validBefore) };
}

async function validateOutbox(saved) {
  check(saved?.version === 1 && saved.task === TASK && saved.budget?.maxPurchases === 1 && saved.budget.amountAtomic === AMOUNT,
    'Existing buyer outbox has an unsupported task/budget. Preserve it for recovery.');
  check(safeApiUrl(saved.api) === saved.api && ADDRESS.test(saved.payer) && ADDRESS.test(saved.recipient), 'Invalid buyer outbox context. Preserve the original file.');
  const order = parseBriefOrder(saved.order);
  const { payment } = validateBriefOrderPayment(order, saved.header, { skipExpiry: true });
  check(saved.body === JSON.stringify({ orderId: order.orderId }) && sameAddress(saved.payer, order.payer) && sameAddress(saved.recipient, order.recipient),
    'Saved original request does not match its order. Preserve it for recovery.');
  savedResearchAcceptance(saved);
  const signer = await recoverTypedDataAddress({ domain: DOMAIN, types: TRANSFER_TYPES, primaryType: 'TransferWithAuthorization',
    message: typedMessage(payment.authorization), signature: payment.signature });
  check(sameAddress(signer, saved.payer), 'Saved authorization signature does not match its buyer. Preserve the original file.');
  return saved;
}

/** The report is useful only if it is exactly the version the buyer authorized. */
export function validatePurchasedDelivery(delivery, saved, now = new Date()) {
  const acceptance = savedResearchAcceptance(saved);
  const artifact = validateArtifact(delivery?.artifact, { requireSaleable: true, allowReferenceDemo: acceptance.allowReferenceDemo, now });
  check(artifact.artifactId === saved.order.artifactId && artifact.artifactHash === saved.order.artifactHash
    && delivery.orderId === saved.order.orderId, 'Delivered report differs from the authorized artifact/order. Keep the original request for recovery.');
  if (acceptance.provenance) check(canonicalJson(researchOfferProvenance(artifact)) === canonicalJson(acceptance.provenance),
    'Delivered report writing method differs from the accepted provenance. Keep the original request for recovery.');
  check(delivery.payment?.mode === 'testnet' && sameAddress(delivery.payment.payer, saved.payer) && TX.test(delivery.payment.txHash),
    'Delivery lacks the expected testnet buyer/settlement receipt.');
  check(typeof delivery.recoveryToken === 'string' && delivery.recoveryToken.length >= 32 && delivery.recoveryToken.length <= 256,
    'Delivery lacks its private recovery capability.');
  const payload = artifact.payload;
  check(Date.parse(payload.evidenceCheckedAt) <= Date.parse(payload.generatedAt), 'Report generation precedes its evidence check.');
  for (const source of payload.sources) {
    check(Date.parse(source.fetchedAt) <= Date.parse(payload.evidenceCheckedAt), 'Report evidence check precedes a cited source retrieval.');
    check(source.publishedAt === null || Date.parse(source.publishedAt) <= Date.parse(source.fetchedAt), 'Source publication date follows its retrieval.');
    check(source.reportPeriod === null || (Number.isFinite(Date.parse(source.reportPeriod)) && Date.parse(source.reportPeriod) <= Date.parse(source.fetchedAt)), 'Source reporting period is invalid.');
  }
  return artifact;
}

function factDisplay(fact) {
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(fact.value);
  const value = fact.unit === 'USD' ? `$${number} USD` : fact.unit === 'USD/share' ? `$${number} per diluted share` : `${number}%`;
  const period = fact.periodStart ? `${fact.periodStart} to ${fact.periodEnd}` : `ending ${fact.periodEnd}`;
  const comparison = fact.comparison ? `; comparable ${fact.comparison.periodKind} ending ${fact.comparison.periodEnd}: ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(fact.comparison.value)} ${fact.unit}` : '';
  return `${fact.label}: ${value} (${fact.periodKind}, ${period}${comparison}; ${fact.basis}).`;
}

/** Deterministic buyer synthesis: selects reported evidence and turns conditions into a follow-up checklist. */
export function createMonitoringMemo(artifact, now = new Date()) {
  const p = artifact.payload;
  const cite = entry => ` ${entry.factIds?.length ? `Facts ${entry.factIds.join(', ')}; ` : ''}sources ${entry.sourceIds.map(id => `[${id}]`).join(', ')}.`;
  const lines = [
    '# NVDA monitoring memo', '',
    'Task: produce a monitoring memo from one purchased NVDA Research Brief.',
    'Buyer: configured demonstration participant. This purchase is not evidence of customer demand.',
    'Method: deterministic extraction and monitoring checklist from the purchased report; no independent research, trading or additional model call.', '',
    `Research preparation: ${researchOfferProvenance(artifact).label}`, '',
    `Consumed artifact: ${artifact.artifactId}`, `Consumed SHA-256: ${artifact.artifactHash}`,
    `Seller revision: ${p.revision}`, `Reporting period: ${p.reportingPeriod.label} (${p.reportingPeriod.end}).`,
    `Evidence checked: ${p.evidenceCheckedAt}`, `Memo produced: ${now.toISOString()}`, '',
    '## Working assessment', '', ...p.executiveSummary.map(entry => `${entry.text}${cite(entry)}`), '',
    '## Evidence to carry forward', '', ...p.facts.map(fact => `- [${fact.id}] ${factDisplay(fact)} Sources ${fact.sourceIds.map(id => `[${id}]`).join(', ')}. Locator: ${fact.locator}${fact.calculation ? ` Calculation: ${fact.calculation}` : ''}`), '',
    '## Supporting arguments', '', ...p.bullCase.map(entry => `- ${entry.text}${cite(entry)}`), '',
    '## Counterarguments', '', ...p.bearCase.map(entry => `- ${entry.text}${cite(entry)}`), '',
    '## Risk register', '', ...p.risks.map(entry => `- ${entry.text}${cite(entry)}`), '',
    '## Monitoring actions', '', ...p.thesisChanges.map((entry, i) => `${i + 1}. Watch: ${entry.observable} Direction: ${entry.direction}. Interpretation: ${entry.text}${cite(entry)} Check subsequent official NVIDIA filings/releases; record the reporting period and compare like periods before updating this assessment.`), '',
    '## Source register', '', ...p.sources.map(source => `- [${source.id}] [${source.title}](${source.url}); published ${source.publishedAt ?? 'not stated'}; reporting period ${source.reportPeriod ?? 'not applicable'}; retrieved ${source.fetchedAt}; retained-source SHA-256 ${source.sha256}.`), '',
    '## Limits', '', ...p.limitations.map(value => `- ${value}`),
    '- NVDAc NAV/multiplier is separate token-reference telemetry; it is not an NVIDIA earnings fact or a share-price target.',
    '- No trade, portfolio allocation or additional purchase is authorized by this buyer task.', '', p.disclaimer, '',
  ];
  return lines.join('\n');
}

function readJson(path) {
  try { return JSON.parse(readFileSync(path, 'utf8')); }
  catch { throw new Error(`Cannot read private buyer state at ${path}. Preserve it for recovery.`); }
}

function acquireTaskLease(taskDir) {
  const file = resolve(taskDir, 'buyer.lease.json'); const token = randomUUID();
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      writePrivateFile(file, JSON.stringify({ pid: process.pid, token }), { exclusive: true });
      return () => { if (existsSync(file) && readJson(file).token === token) unlinkSync(file); };
    } catch (error) {
      if (!existsSync(file)) throw error;
      const previous = readJson(file);
      check(Number.isInteger(previous.pid) && previous.pid > 0 && typeof previous.token === 'string', 'Invalid buyer task lease. Preserve it for reconciliation.');
      try { process.kill(previous.pid, 0); throw new Error('Another live buyer owns this task directory. Wait for it to finish.'); }
      catch (probe) {
        if (probe.code !== 'ESRCH') throw probe;
        if (readJson(file).token === previous.token) unlinkSync(file);
      }
    }
  }
  throw new Error('Buyer task lease changed concurrently. Retry the same task directory.');
}

async function request(fetcher, url, options = {}) {
  let response;
  try { response = await fetcher(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(45_000) }); }
  catch { throw new Error('API request did not return a usable response. Re-run the SAME task directory; an existing authorization will be recovered without signing again.'); }
  let value;
  try {
    // Bound an unexpected proxy/model error page without printing response contents.
    const content = await response.text();
    check(Buffer.byteLength(content, 'utf8') <= 2_000_000, 'API response exceeded the buyer limit.');
    value = JSON.parse(content);
  } catch { throw new Error('API response was not bounded valid JSON. Re-run the SAME task directory for recovery.'); }
  return { response, value };
}

async function defaultBalanceCheck(account, rpc) {
  const client = createPublicClient({ transport: http(rpc ?? 'https://sepolia.base.org', { timeout: 10_000, retryCount: 1 }) });
  check(await client.getChainId() === 84532, 'Buyer RPC must be Base Sepolia. Nothing was signed.');
  const balance = await client.readContract({ address: USDC,
    abi: [{ type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'owner', type: 'address' }], outputs: [{ type: 'uint256' }] }],
    functionName: 'balanceOf', args: [account.address] });
  check(balance >= BigInt(AMOUNT), 'Buyer needs at least 5 Circle test USDC on Base Sepolia. Nothing was signed.');
  return balance;
}

/** Reusing taskDir never authorizes a second payment, including after an expired offer. */
export async function runBuyerTask(options = {}, dependencies = {}) {
  const api = safeApiUrl(options.api ?? 'http://127.0.0.1:3001');
  const taskDir = resolve(options.taskDir ?? '.private/buyer-agent/nvda-monitoring');
  check(!options.settlementTx || TX.test(options.settlementTx), 'Settlement hint must be a transaction hash.');
  ensurePrivateDirectory(taskDir);
  const release = acquireTaskLease(taskDir);
  try {
  const fetcher = dependencies.fetch ?? fetch; const clock = dependencies.now ?? (() => new Date());
  const eventsFile = resolve(taskDir, 'execution.json');
  const events = existsSync(eventsFile) ? readJson(eventsFile) : [];
  const log = message => {
    events.push({ at: clock().toISOString(), message });
    writePrivateFile(eventsFile, JSON.stringify(events, null, 2));
    (dependencies.log ?? console.log)(message);
  };
  const outboxFile = resolve(taskDir, 'signed-request.json');
  const receiptFile = resolve(taskDir, 'private-receipt.json');
  const reportFile = resolve(taskDir, 'purchased-report.json');
  const memoFile = resolve(taskDir, 'monitoring-memo.md');
    let saved;
    if (existsSync(outboxFile)) {
      saved = await validateOutbox(readJson(outboxFile));
      check(saved.api === api, 'Task belongs to a different API URL. Use its original AGENT_API_URL; no replacement was signed.');
      if (options.recipient) check(sameAddress(options.recipient, saved.recipient), 'Task belongs to a different recipient; no replacement was signed.');
      log(`Recovering original order ${saved.order.orderId}; one-purchase budget remains locked.`);
      if (saved.researchAcceptance) log(`Original research acceptance: ${saved.researchAcceptance.provenance.label}`);
    } else {
      check(!existsSync(receiptFile) && !existsSync(reportFile), 'Task has prior purchase evidence but no signed request. Preserve the task; no replacement was signed.');
      check(!options.recoverOnly, 'No saved authorization exists in this task directory. Nothing was signed.');
      check(!options.settlementTx, 'A settlement hint requires its original saved authorization. Nothing was signed.');
      check(ADDRESS.test(options.recipient ?? '') && !/^0x0{40}$/i.test(options.recipient), 'Set X402_PAY_TO_ADDRESS to the independently checked seller vault recipient. Nothing was signed.');
      let account = dependencies.account;
      if (!account) {
        check(typeof options.privateKey === 'string' && /^(?:0x)?[0-9a-fA-F]{64}$/.test(options.privateKey), 'Configure a separate PAYER_PRIVATE_KEY locally, or use --buyer-file. Never send a key in chat.');
        try { account = privateKeyToAccount(options.privateKey.startsWith('0x') ? options.privateKey : `0x${options.privateKey}`); }
        catch { throw new Error('Invalid local buyer key. Its value is never printed.'); }
      }
      check(!options.buyerAddress || sameAddress(account.address, options.buyerAddress), 'Buyer key and configured buyer address differ. Nothing was signed.');
      log(TASK); log('Participant: configured demonstration buyer; budget: one purchase, maximum 5 Circle test USDC.');
      const { response: healthResponse, value: health } = await request(fetcher, `${api}/api/health`);
      check(healthResponse.ok, 'Seller health check failed. Nothing was signed.');
      assertLivePaymentHealth(health);
      check(ADDRESS.test(health.ownerWallet ?? '') && ADDRESS.test(health.operatorWallet ?? '') && ADDRESS.test(health.treasuryAddress ?? health.agentWallet ?? ''),
        'Seller must expose owner/operator/vault identities for separate-buyer verification. Nothing was signed.');
      check(sameAddress(health.x402?.payTo, options.recipient), 'Seller health recipient differs from the configured recipient. Nothing was signed.');
      check(![options.recipient, health.ownerWallet, health.operatorWallet, health.agentWallet, health.treasuryAddress].some(address => sameAddress(address, account.address)),
        'Use a separate buyer wallet; owner, operator and vault cannot be this buyer. Nothing was signed.');
      await (dependencies.balanceCheck ?? defaultBalanceCheck)(account, options.rpc);
      const { response: first, value: offer } = await request(fetcher, `${api}/api/brief`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payer: account.address }) });
      check(first.status === 402, `Seller returned ${first.status}; no valid paid offer was received. Nothing was signed.`);
      const { accepted, order, resource, provenance } = validateBuyerOffer(offer, { recipient: options.recipient, payer: account.address, health, api, expectedResource: options.expectedResource, allowReferenceDemo: options.allowReferenceDemo, now: clock() });
      log(`Validated offer: 5 Circle test USDC on ${NETWORK}; recipient ${order.recipient}; buyer ${order.payer}.`);
      log(`Authorized product revision: ${order.artifactId}; SHA-256 ${order.artifactHash}.`);
      log(`Accepted research preparation: ${provenance.label}`);
      const seconds = Math.floor(clock().getTime() / 1000);
      const authorization = { from: account.address, to: order.recipient, value: AMOUNT,
        validAfter: String(Math.max(0, seconds - 60)), validBefore: String(Math.min(Math.floor(Date.parse(order.expiresAt) / 1000), seconds + accepted.maxTimeoutSeconds)), nonce: order.nonce };
      let signature;
      try { signature = await account.signTypedData({ domain: DOMAIN, types: TRANSFER_TYPES, primaryType: 'TransferWithAuthorization', message: typedMessage(authorization) }); }
      catch { throw new Error('Buyer authorization was not signed. No request was submitted.'); }
      const paymentPayload = { x402Version: 2, scheme: 'exact', network: NETWORK,
        resource: { url: resource, description: 'NVDA Research Brief — $5 test USDC (Base Sepolia)', mimeType: 'application/json' },
        accepted, payload: { signature, authorization } };
      const header = Buffer.from(JSON.stringify(paymentPayload)).toString('base64');
      saved = await validateOutbox({ version: 1, task: TASK, budget: { maxPurchases: 1, amountAtomic: AMOUNT }, api,
        payer: account.address, recipient: options.recipient, order, header, body: JSON.stringify({ orderId: order.orderId }),
        researchAcceptance: { artifactHash: order.artifactHash, provenance, allowReferenceDemo: provenance.mode === 'reviewed-reference-demo' }, createdAt: clock().toISOString() });
      // Check remaining validity before saving the one and only signed request.
      validateBriefOrderPayment(order, header, { now: clock() });
      writePrivateFile(outboxFile, JSON.stringify(saved, null, 2), { exclusive: true });
      log(`Original signed request persisted privately before submission: ${outboxFile}`);
    }

    let delivery;
    if (existsSync(receiptFile) && !options.verifyRecovery) {
      delivery = readJson(receiptFile).delivery;
      log('Using saved purchase receipt; no network payment or additional authorization.');
    } else {
      const { response, value } = await request(fetcher, `${saved.api}/api/brief`, { method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Payment': saved.header, ...(options.settlementTx ? { 'X-Settlement-Transaction': options.settlementTx } : {}) }, body: saved.body });
      check(response.status === 200, `Purchase/recovery is unresolved (HTTP ${response.status}). Keep this task directory and re-run it; NEVER create a replacement authorization.`);
      delivery = value;
      // Save receipt before validation so anomalous paid responses and private capabilities remain recoverable.
      if (existsSync(receiptFile)) {
        const prior = readJson(receiptFile);
        check(prior.delivery?.payment?.txHash?.toLowerCase() === delivery.payment?.txHash?.toLowerCase(), 'Recovery returned a different settlement. Original receipt was preserved.');
      } else writePrivateFile(receiptFile, JSON.stringify({ api: saved.api, delivery, savedAt: clock().toISOString() }, null, 2), { exclusive: true });
    }
    const artifact = validatePurchasedDelivery(delivery, saved, clock());
    writePrivateFile(reportFile, JSON.stringify(artifact, null, 2));
    const memo = createMonitoringMemo(artifact, clock());
    writePrivateFile(memoFile, memo);
    log(`Payment confirmed: ${delivery.payment.txHash} (Base Sepolia testnet).`);
    log(`Consumed artifact SHA-256: ${artifact.artifactHash}`);
    log(`Validated report saved privately: ${reportFile}`);
    log(`Cited monitoring memo saved: ${memoFile}`);
    return { artifactHash: artifact.artifactHash, artifactId: artifact.artifactId, txHash: delivery.payment.txHash, taskDir, reportFile, receiptFile, memoFile, memo };
  } finally { release(); }
}

export function parseArguments(args) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    const option = args[i];
    if (option === '--help' || option === '-h') options.help = true;
    else if (option === '--recover-only') options.recoverOnly = true;
    else if (option === '--verify-recovery') options.verifyRecovery = true;
    else if (option === '--allow-reference-demo') options.allowReferenceDemo = true;
    else if (['--task-dir', '--buyer-file', '--settlement-tx'].includes(option)) {
      check(typeof args[i + 1] === 'string' && !args[i + 1].startsWith('--'), `Missing value for ${option}.`);
      options[{ '--task-dir': 'taskDir', '--buyer-file': 'buyerFile', '--settlement-tx': 'settlementTx' }[option]] = args[++i];
    } else throw new Error(`Unsupported argument: ${option}. Use --help.`);
  }
  return options;
}

const HELP = `Configured Agent CFO demonstration buyer — one NVDA monitoring task

  node --env-file-if-exists=.private/buyer.env --import tsx scripts/buyer-agent.mjs
  node --import tsx scripts/buyer-agent.mjs --recover-only --verify-recovery

Local configuration: PAYER_PRIVATE_KEY, X402_PAY_TO_ADDRESS, AGENT_API_URL.
Optional: BASE_SEPOLIA_RPC_URL, X402_RESOURCE_URL (when the offer uses a different public resource URL).
Never paste a key into chat or a command line. A ChatGPT subscription is not a buyer wallet.

  --buyer-file PATH       Local private JSON {privateKey,address}; no secret is printed.
  --task-dir PATH         Default .private/buyer-agent/nvda-monitoring. Reuse it for all retries.
  --recover-only          Refuse to sign; recover an existing original signed request.
  --verify-recovery       Replay the SAME saved authorization even if a receipt is already saved.
  --settlement-tx HASH    Optional known settlement hint; never creates a new authorization.
  --allow-reference-demo Accept only the pinned dated, precomputed source-checked reference demo.
                         No runtime model call is claimed. Payment remains real Base Sepolia test USDC.

The reference-demo option is required before its first authorization. Its accepted provenance is
saved with the original request, so recovery reuses that decision without needing this flag again.

One task directory permits at most one 5-test-USDC purchase. A new directory is an explicit new
task/budget, not a remedy for uncertain settlement. Preserve signed-request.json and the private
receipt; they are access capabilities. Report, receipt and cited memo remain in the private task directory.
`;

export async function main() {
  const args = parseArguments(process.argv.slice(2));
  if (args.help) { console.log(HELP); return; }
  let buyer = {};
  if (args.buyerFile) {
    try { buyer = JSON.parse(readFileSync(resolve(args.buyerFile), 'utf8')); }
    catch { throw new Error('Buyer file is unreadable or invalid JSON. Inspect it locally; its contents are never printed.'); }
  }
  await runBuyerTask({ ...args, api: process.env.AGENT_API_URL, recipient: process.env.X402_PAY_TO_ADDRESS,
    privateKey: args.buyerFile ? buyer.privateKey : process.env.PAYER_PRIVATE_KEY,
    buyerAddress: buyer.address, rpc: process.env.BASE_SEPOLIA_RPC_URL, expectedResource: process.env.X402_RESOURCE_URL });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => { console.error(`Buyer task stopped: ${error.message}`); process.exitCode = 1; });
}
