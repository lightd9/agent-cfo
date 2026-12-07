import { createHash } from 'node:crypto';

export const RESEARCH_SCHEMA_VERSION = 'nvda-research-v1' as const;
/** The temporary demo may sell only these already reviewed, unchanged bytes. */
export const REFERENCE_DEMO_ARTIFACT_HASH = 'df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68' as const;
export const REFERENCE_DEMO_DISCLOSURE = 'Precomputed source-checked reference demo; fixed dated snapshot, no runtime model call. It is not a newly refreshed report.';
export type ResearchOfferProvenance = {
  mode: 'model-generated' | 'reviewed-reference-demo';
  generationMethod: 'openai' | 'reference-reviewed';
  label: string;
  freshness: 'current-discovery-check' | 'dated-fixed-snapshot';
};
export type Citation = { text: string; sourceIds: string[]; factIds: string[] };
export type EvidenceSource = {
  id: string; title: string; url: string; sha256: string; fetchedAt: string;
  publishedAt: string | null; reportPeriod: string | null; accession: string | null;
  kind: 'sec-submissions' | 'sec-companyfacts' | 'sec-filing' | 'issuer-release' | 'issuer-supplement';
  retainedPath: string;
};
export type ResearchFact = {
  id: string; label: string; value: number; unit: 'USD' | 'USD/share' | 'percent';
  periodKind: 'quarter' | 'year-to-date' | 'annual'; periodStart: string | null; periodEnd: string;
  comparison: { value: number; periodStart: string | null; periodEnd: string; periodKind: 'quarter' | 'year-to-date' | 'annual' } | null;
  sourceIds: string[]; locator: string; basis: 'reported' | 'calculated'; calculation: string | null;
};
export type ResearchNarrative = {
  executiveSummary: Citation[]; bullCase: Citation[]; bearCase: Citation[]; risks: Citation[];
  thesisChanges: Array<Citation & { direction: 'strengthen' | 'weaken' | 'either'; observable: string }>;
};
export type ResearchPayload = ResearchNarrative & {
  product: 'NVDA Research Brief'; title: string; question: string; revision: string;
  reportingPeriod: { label: string; start: string | null; end: string; kind: 'quarter' | 'annual' };
  evidenceCheckedAt: string; generatedAt: string;
  coverage: { latestFinancialDisclosure: string; latestFilingDate: string; latestFinancialAccession: string; incorporatedAccessions: string[]; unincorporatedDisclosures: string[]; status: 'current-checked' | 'incomplete' };
  facts: ResearchFact[]; sources: EvidenceSource[]; limitations: string[];
  tokenReference: { status: 'available' | 'unavailable'; navUsd: number | null; multiplier: number | null; sourceTimestamp: string | null; fetchedAt: string; sourceUrl: string; freezeStatus: 'open' | 'frozen' | 'unknown'; note: string };
  generation: { method: 'reference-reviewed' | 'openai'; provider?: 'openai' | 'openai-compatible'; apiOrigin?: string; model: string | null; responseId: string | null; latencyMs: number; inputTokens: number | null; outputTokens: number | null; estimatedCostUsd: number | null; costBasis: string };
  disclaimer: string;
};
export type ResearchArtifact = { schemaVersion: typeof RESEARCH_SCHEMA_VERSION; artifactId: string; artifactHash: string; payload: ResearchPayload };

/** Canonical JSON: sorted object keys, JSON number/string encoding, ordered arrays. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (typeof value === 'object' && value && Object.getPrototypeOf(value) === Object.prototype) {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`).join(',')}}`;
  }
  throw new Error('Research payload must contain only finite JSON values.');
}
export function sha256(value: string | Uint8Array): string { return createHash('sha256').update(value).digest('hex'); }
export function hashPayload(payload: unknown): string { return sha256(canonicalJson(payload)); }
function check(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(`Invalid research artifact: ${message}`); }
function date(value: unknown): boolean { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T.*Z)?$/.test(value) && Number.isFinite(Date.parse(value)); }
function text(value: unknown): boolean { return typeof value === 'string' && value.trim().length > 0 && value.length <= 6000; }

export function validateArtifact(value: unknown, options: { requireSaleable?: boolean; requireFreshCoverage?: boolean; allowReferenceDemo?: boolean; now?: Date } = {}): ResearchArtifact {
  const a = value as ResearchArtifact;
  check(a && a.schemaVersion === RESEARCH_SCHEMA_VERSION && /^[a-f0-9]{64}$/.test(a.artifactHash), 'schema/hash');
  check(a.artifactHash === hashPayload(a.payload), 'payload hash mismatch');
  check(a.artifactId === `nvda-${a.artifactHash}`, 'artifact identity');
  const p = a.payload; check(p?.product === 'NVDA Research Brief' && text(p.title) && text(p.question) && text(p.revision), 'product');
  check(date(p.evidenceCheckedAt) && date(p.generatedAt) && date(p.reportingPeriod?.end), 'dates');
  const now = options.now?.getTime() ?? Date.now();
  check(Date.parse(p.generatedAt) <= now + 60_000 && Date.parse(p.evidenceCheckedAt) <= now + 60_000, 'future timestamp');
  check(Date.parse(p.generatedAt) >= Date.parse(p.evidenceCheckedAt), 'generation precedes evidence check');
  check(Date.parse(p.reportingPeriod.end) <= Date.parse(p.evidenceCheckedAt), 'future reporting period');
  check(Array.isArray(p.sources) && p.sources.length >= 2, 'source pack');
  const sources = new Set<string>();
  for (const s of p.sources) {
    check(text(s.id) && !sources.has(s.id) && /^[a-f0-9]{64}$/.test(s.sha256) && date(s.fetchedAt), 'source identity/hash/date');
    const u = new URL(s.url); check(u.protocol === 'https:' && ['www.sec.gov', 'data.sec.gov', 'investor.nvidia.com'].includes(u.hostname), 'primary-source URL');
    check(s.publishedAt === null || date(s.publishedAt), 'source publication date');
    check(Date.parse(s.fetchedAt)<=Date.parse(p.evidenceCheckedAt), 'source fetched after evidence check');
    check(s.publishedAt===null||Date.parse(s.publishedAt)<=Date.parse(s.fetchedAt), 'source published after retrieval');
    check(s.reportPeriod===null||(date(s.reportPeriod)&&Date.parse(s.reportPeriod)<=Date.parse(s.fetchedAt)), 'source reporting/event date');
    check(text(s.retainedPath) && !s.retainedPath.includes('..') && !/^[\\/]|^[A-Za-z]:/.test(s.retainedPath), 'retained source path');
    sources.add(s.id);
  }
  check(Array.isArray(p.facts) && p.facts.length >= 3 && p.facts.length <= 5, 'three to five facts');
  const facts = new Set<string>();
  for (const f of p.facts) {
    check(text(f.id) && !facts.has(f.id) && text(f.label) && Number.isFinite(f.value), 'fact identity/value');
    check(['USD','USD/share','percent'].includes(f.unit) && ['quarter','year-to-date','annual'].includes(f.periodKind) && date(f.periodEnd), 'fact unit/period');
    check(f.periodStart === null || date(f.periodStart), 'fact start');
    check(Array.isArray(f.sourceIds) && f.sourceIds.length && f.sourceIds.every(id => sources.has(id)) && text(f.locator), 'fact citation');
    check(f.basis === 'reported' || (f.basis === 'calculated' && text(f.calculation)), 'fact basis');
    if (f.comparison) check(f.comparison.periodKind === f.periodKind && date(f.comparison.periodEnd) && Number.isFinite(f.comparison.value) && Date.parse(f.comparison.periodEnd) < Date.parse(f.periodEnd), 'comparable fact period');
    facts.add(f.id);
  }
  for (const [key, minimum] of [['executiveSummary',1],['bullCase',2],['bearCase',2],['risks',3],['thesisChanges',3]] as const) {
    check(Array.isArray(p[key]) && p[key].length >= minimum && p[key].length <= 8, key);
    for (const c of p[key]) {
      check(text(c.text) && !/[0-9]/.test(c.text), 'numeric claims belong in deterministic facts, not generated prose');
      check(Array.isArray(c.sourceIds) && c.sourceIds.length && c.sourceIds.every(id => sources.has(id)), 'unknown/missing source citation');
      check(Array.isArray(c.factIds) && c.factIds.every(id => facts.has(id)), 'unknown fact citation');
      if (key === 'thesisChanges') check(text((c as ResearchPayload['thesisChanges'][0]).observable) && !/[0-9]/.test((c as ResearchPayload['thesisChanges'][0]).observable), 'observable condition');
    }
  }
  check(Array.isArray(p.limitations) && p.limitations.length >= 2 && p.limitations.every(text) && text(p.disclaimer), 'limitations/disclaimer');
  check(p.tokenReference && ['available','unavailable'].includes(p.tokenReference.status) && date(p.tokenReference.fetchedAt), 'token reference');
  if (p.tokenReference.status === 'available') check(Number.isFinite(p.tokenReference.navUsd) && Number(p.tokenReference.navUsd) > 0 && Number(p.tokenReference.multiplier) > 0 && date(p.tokenReference.sourceTimestamp), 'token values');
  else check(p.tokenReference.navUsd === null && p.tokenReference.multiplier === null && p.tokenReference.sourceTimestamp === null, 'unavailable telemetry has no invented values');
  check(p.coverage && Array.isArray(p.coverage.unincorporatedDisclosures) && Array.isArray(p.coverage.incorporatedAccessions), 'disclosure coverage');
  check(date(p.coverage.latestFinancialDisclosure)&&date(p.coverage.latestFilingDate)&&p.sources.some(s=>s.accession===p.coverage.latestFinancialAccession),'financial disclosure identity');
  check(p.generation && ['reference-reviewed','openai'].includes(p.generation.method), 'generation provenance');
  const referenceDemo = options.allowReferenceDemo === true && a.artifactHash === REFERENCE_DEMO_ARTIFACT_HASH
    && p.generation.method === 'reference-reviewed' && p.generation.model === null && p.generation.responseId === null;
  if (options.requireSaleable) {
    check(p.coverage.status === 'current-checked' && p.coverage.unincorporatedDisclosures.length === 0, 'unincorporated disclosure');
    check(referenceDemo || (p.generation.method === 'openai' && text(p.generation.model) && text(p.generation.responseId)), 'real model generation required; the reviewed reference demo requires explicit opt-in and its exact pinned hash');
  }
  if(options.requireFreshCoverage && !referenceDemo) check(now-Date.parse(p.evidenceCheckedAt)<=86_400_000,'disclosure discovery check older than twenty-four hours; refresh before new offers');
  return a;
}
/** Metadata is disclosed before signing; the payload hash also binds its real provenance. */
export function researchOfferProvenance(value: ResearchArtifact): ResearchOfferProvenance {
  const artifact = validateArtifact(value, { requireSaleable: true, allowReferenceDemo: true });
  if (artifact.payload.generation.method === 'reference-reviewed') return {
    mode: 'reviewed-reference-demo', generationMethod: 'reference-reviewed',
    label: REFERENCE_DEMO_DISCLOSURE, freshness: 'dated-fixed-snapshot',
  };
  return { mode: 'model-generated', generationMethod: 'openai',
    label: 'Model-generated research revision; source dates and generation provenance are retained.',
    freshness: 'current-discovery-check' };
}
export function createArtifact(payload: ResearchPayload): ResearchArtifact {
  const artifactHash = hashPayload(payload);
  return validateArtifact({ schemaVersion: RESEARCH_SCHEMA_VERSION, artifactId: `nvda-${artifactHash}`, artifactHash, payload });
}
