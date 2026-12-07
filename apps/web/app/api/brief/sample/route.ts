import reference from '../../../../../../docs/research/reference-brief.json';
import { validateArtifact } from '../../../../../agent/src/research/contract';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

// Bundling this public editorial sample keeps it readable without the seller API.
// Validation preserves its original payload, dates and canonical content hash.
const savedReference = validateArtifact(reference);
const label = 'Public checked reference sample; purchased generation has its own immutable revision and hash';
const responseHeaders = { 'cache-control': 'no-store' };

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
      return Response.json({
        sample: { schemaVersion: sample.schemaVersion, artifactId: sample.artifactId, artifactHash: sample.artifactHash, payload: sample.payload },
        saleAvailable: result.saleAvailable === true, sampleSource: 'upstream', label,
      }, { headers: responseHeaders });
    } catch {
      // No upstream diagnostic, credential or payment challenge belongs in this public fallback.
    }
  }
  return Response.json({
    sample: savedReference, saleAvailable: false, sampleSource: 'saved-reference', label,
  }, { headers: responseHeaders });
}
