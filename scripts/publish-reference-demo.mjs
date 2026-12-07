#!/usr/bin/env node
// Deliberate, offline publication of the single already reviewed reference.
// This never changes evidence dates, contacts a writer, or loads treasury keys.
import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateArtifact, researchOfferProvenance } from '../apps/agent/src/research/contract.ts';
import { publishArtifact, verifyReferenceDemoEvidence } from '../apps/agent/src/research/publication.ts';

export async function publishReferenceDemo({ root = fileURLToPath(new URL('..', import.meta.url)), directory } = {}) {
  const artifact = validateArtifact(JSON.parse(await readFile(join(root, 'docs/research/reference-brief.json'), 'utf8')), { requireSaleable: true, allowReferenceDemo: true });
  await verifyReferenceDemoEvidence(artifact, root);
  const result = await publishArtifact(resolve(directory ?? process.env.RESEARCH_PUBLICATION_DIR ?? join(root, '.private/research')), artifact, { allowReferenceDemo: true, evidenceRoot: root });
  return { status: 'reviewed-reference-demo-published', artifactId: artifact.artifactId, artifactHash: artifact.artifactHash,
    evidenceCheckedAt: artifact.payload.evidenceCheckedAt, generatedAt: artifact.payload.generatedAt,
    provenance: researchOfferProvenance(artifact), ...result,
    serverOptIn: 'RESEARCH_ALLOW_REFERENCE_DEMO=true (testnet only)', buyerOptIn: '--allow-reference-demo',
    realModelGenerationCompleted: false };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (process.argv.length !== 3 || process.argv[2] !== '--publish') {
    console.error('Usage: node --import tsx scripts/publish-reference-demo.mjs --publish. Explicitly publishes the pinned dated reference, not model-generated research.');
    process.exitCode = 1;
  } else {
    try { console.log(JSON.stringify(await publishReferenceDemo())); }
    catch { console.error('Reference demo publication refused: preserve the exact reviewed artifact, retained evidence and checksums. No report dates or provenance were changed.'); process.exitCode = 1; }
  }
}
