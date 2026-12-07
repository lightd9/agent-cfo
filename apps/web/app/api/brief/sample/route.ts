import reference from '../../../../../../docs/research/reference-brief.json';
import { validateArtifact, canonicalJson, researchOfferProvenance, REFERENCE_DEMO_ARTIFACT_HASH, type ResearchArtifact } from '../../../../../agent/src/research/contract';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

// Bundling this public editorial sample keeps it readable without the seller API.
// Validation preserves its original payload, dates and canonical content hash.
const savedReference = validateArtifact(reference);
const label = 'Public checked reference sample; any sale separately identifies its writing method, dates and immutable hash';
const responseHeaders = { 'cache-control': 'no-store' };

function publicOffer(value: any, sample: ResearchArtifact) {
  if (!value || !/^[a-f0-9]{64}$/.test(value.artifactHash ?? '') || value.artifactId !== `nvda-${value.artifactHash}`
    || typeof value.evidenceCheckedAt !== 'string' || !Number.isFinite(Date.parse(value.evidenceCheckedAt))) return null;
  const p = value.provenance;
  if (p?.mode === 'reviewed-reference-demo') {
    const expected = researchOfferProvenance(sample);
    if (value.artifactHash !== REFERENCE_DEMO_ARTIFACT_HASH || value.artifactHash !== sample.artifactHash
      || value.evidenceCheckedAt !== sample.payload.evidenceCheckedAt || canonicalJson(p) !== canonicalJson(expected)) return null;
    return { artifactId: sample.artifactId, artifactHash: sample.artifactHash, evidenceCheckedAt: sample.payload.evidenceCheckedAt, provenance: expected };
  }
  if (p?.mode !== 'model-generated' || p.generationMethod !== 'openai' || p.freshness !== 'current-discovery-check'
    || p.label !== 'Model-generated research revision; source dates and generation provenance are retained.'
    || value.artifactHash === REFERENCE_DEMO_ARTIFACT_HASH) return null;
  return { artifactId: value.artifactId, artifactHash: value.artifactHash, evidenceCheckedAt: value.evidenceCheckedAt,
    provenance: { mode: p.mode, generationMethod: p.generationMethod, label: p.label, freshness: p.freshness } };
}

export async function GET() {
  const upstream = process.env.AGENT_API_URL?.trim();
  if (upstream) {
    try {
      const target = new URL('/api/brief/sample', upstream);
      if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) throw new Error('Invalid upstream.');
      const response = await fetch(target, {
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3_000),
      });
      if (!response.ok) throw new Error('Sample service unavailable.');
      const result = await response.json();
      const sample = validateArtifact(result.sample);
      if (sample.payload.generation.method !== 'reference-reviewed') throw new Error('Not a checked reference sample.');
      const offer = result.saleAvailable === true ? publicOffer(result.offer, sample) : null;
      return Response.json({
        sample: { schemaVersion: sample.schemaVersion, artifactId: sample.artifactId, artifactHash: sample.artifactHash, payload: sample.payload },
        saleAvailable: offer !== null, offer, sampleSource: 'upstream', label,
      }, { headers: responseHeaders });
    } catch {
      // No upstream diagnostic, credential or payment challenge belongs in this public fallback.
    }
  }
  return Response.json({
    sample: savedReference, saleAvailable: false, offer: null, sampleSource: 'saved-reference', label,
  }, { headers: responseHeaders });
}
