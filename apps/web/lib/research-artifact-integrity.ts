import type { ResearchArtifact } from '../../agent/src/research/contract';

/** Canonical JSON used by the seller when hashing the immutable research payload. */
export function canonicalResearchJson(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalResearchJson).join(',')}]`;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalResearchJson((value as Record<string, unknown>)[key])}`).join(',')}}`;
  }
  throw new Error('Research payload must contain only finite JSON values.');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isNullableString = (value: unknown): value is string | null => value === null || isString(value);
const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every(isString);

/**
 * Check the complete render-facing shape before a React report is allowed to
 * dereference nested values. This is deliberately separate from the seller's
 * business validator: the browser must fail closed even for a malformed saved
 * value, while recovery still needs to be able to inspect its receipt.
 */
export function isResearchArtifactRenderSafe(value: unknown): value is ResearchArtifact {
  if (!isRecord(value) || value.schemaVersion !== 'nvda-research-v1'
    || !isString(value.artifactHash) || !/^[a-f0-9]{64}$/.test(value.artifactHash)
    || value.artifactId !== `nvda-${value.artifactHash}` || !isRecord(value.payload)) return false;
  const p = value.payload;
  const period = p.reportingPeriod;
  const coverage = p.coverage;
  const generation = p.generation;
  const token = p.tokenReference;
  if (p.product !== 'NVDA Research Brief' || !isString(p.title) || !isString(p.question) || !isString(p.revision)
    || !isString(p.evidenceCheckedAt) || !isString(p.generatedAt)
    || !isRecord(period) || !isString(period.label) || !isNullableString(period.start) || !isString(period.end)
    || !['quarter', 'annual'].includes(String(period.kind))
    || !isRecord(coverage) || !isString(coverage.latestFinancialDisclosure) || !isString(coverage.latestFilingDate)
    || !isString(coverage.latestFinancialAccession) || !isStringArray(coverage.incorporatedAccessions)
    || !isStringArray(coverage.unincorporatedDisclosures) || !['current-checked', 'incomplete'].includes(String(coverage.status))
    || !isRecord(generation) || !['reference-reviewed', 'openai'].includes(String(generation.method))
    || !isNullableString(generation.model) || !isNullableString(generation.responseId)
    || typeof generation.latencyMs !== 'number' || !Number.isFinite(generation.latencyMs)
    || !(generation.inputTokens === null || typeof generation.inputTokens === 'number')
    || !(generation.outputTokens === null || typeof generation.outputTokens === 'number')
    || !(generation.estimatedCostUsd === null || typeof generation.estimatedCostUsd === 'number')
    || !isString(generation.costBasis)
    || !isRecord(token) || !['available', 'unavailable'].includes(String(token.status))
    || !(token.navUsd === null || (typeof token.navUsd === 'number' && Number.isFinite(token.navUsd)))
    || !(token.multiplier === null || (typeof token.multiplier === 'number' && Number.isFinite(token.multiplier)))
    || !isNullableString(token.sourceTimestamp) || !isString(token.fetchedAt) || !isString(token.sourceUrl)
    || !['open', 'frozen', 'unknown'].includes(String(token.freezeStatus)) || !isString(token.note)
    || !isStringArray(p.limitations) || !isString(p.disclaimer)) return false;

  const sourceIds = new Set<string>();
  if (!Array.isArray(p.sources) || p.sources.some(source => {
    if (!isRecord(source) || !isString(source.id) || sourceIds.has(source.id) || !isString(source.title)
      || !isString(source.url) || !isString(source.sha256) || !isString(source.fetchedAt)
      || !isNullableString(source.publishedAt) || !isNullableString(source.reportPeriod)
      || !isNullableString(source.accession) || !isString(source.kind) || !isString(source.retainedPath)) return true;
    sourceIds.add(source.id);
    return false;
  })) return false;

  const factIds = new Set<string>();
  if (!Array.isArray(p.facts) || p.facts.some(fact => {
    if (!isRecord(fact) || !isString(fact.id) || factIds.has(fact.id) || !isString(fact.label)
      || typeof fact.value !== 'number' || !Number.isFinite(fact.value)
      || !['USD', 'USD/share', 'percent'].includes(String(fact.unit))
      || !['quarter', 'year-to-date', 'annual'].includes(String(fact.periodKind))
      || !isNullableString(fact.periodStart) || !isString(fact.periodEnd)
      || !(fact.comparison === null || (isRecord(fact.comparison)
        && typeof fact.comparison.value === 'number' && Number.isFinite(fact.comparison.value)
        && isNullableString(fact.comparison.periodStart) && isString(fact.comparison.periodEnd)
        && ['quarter', 'year-to-date', 'annual'].includes(String(fact.comparison.periodKind))))
      || !isStringArray(fact.sourceIds) || !isString(fact.locator)
      || !['reported', 'calculated'].includes(String(fact.basis)) || !isNullableString(fact.calculation)) return true;
    factIds.add(fact.id);
    return false;
  })) return false;

  const citationArray = (value: unknown): boolean => Array.isArray(value) && value.every(entry => isRecord(entry)
    && isString(entry.text) && isStringArray(entry.sourceIds) && isStringArray(entry.factIds));
  if (!citationArray(p.executiveSummary) || !citationArray(p.bullCase) || !citationArray(p.bearCase)
    || !citationArray(p.risks) || !Array.isArray(p.thesisChanges) || p.thesisChanges.some(entry => !isRecord(entry)
      || !isString(entry.text) || !isStringArray(entry.sourceIds) || !isStringArray(entry.factIds)
      || !isString(entry.observable) || !['strengthen', 'weaken', 'either'].includes(String(entry.direction)))) return false;
  return true;
}

/** Verify identity and canonical payload bytes before recovered content is persisted. */
export async function verifyResearchArtifactIntegrity(value: unknown): Promise<boolean> {
  if (!isRecord(value) || value.schemaVersion !== 'nvda-research-v1'
    || typeof value.artifactHash !== 'string' || !/^[a-f0-9]{64}$/.test(value.artifactHash)
    || value.artifactId !== `nvda-${value.artifactHash}` || !isRecord(value.payload)) return false;
  if (!globalThis.crypto?.subtle) return false;
  try {
    const bytes = new TextEncoder().encode(canonicalResearchJson(value.payload));
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    return hash === value.artifactHash;
  } catch {
    return false;
  }
}
