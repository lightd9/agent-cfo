import { open, mkdir, readFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { canonicalJson, validateArtifact, researchOfferProvenance, REFERENCE_DEMO_ARTIFACT_HASH, type ResearchArtifact } from './contract.ts';
import { verifyEvidenceFiles, type EvidencePack } from './evidence.ts';

export type PublicationOptions = { allowReferenceDemo?: boolean; evidenceRoot?: string; now?: Date };
const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));

/** Offline verification only: no source refresh, model call, or date rewriting. */
export async function verifyReferenceDemoEvidence(artifact: ResearchArtifact, root = repositoryRoot): Promise<void> {
  validateArtifact(artifact, { requireSaleable: true, allowReferenceDemo: true });
  if (artifact.artifactHash !== REFERENCE_DEMO_ARTIFACT_HASH || artifact.payload.generation.method !== 'reference-reviewed') throw new Error('Only the pinned reviewed reference can use demo evidence verification.');
  const pack = JSON.parse(await readFile(join(root, 'docs/research/evidence-pack.json'), 'utf8')) as EvidencePack;
  for (const field of ['evidenceCheckedAt', 'facts', 'sources', 'reportingPeriod', 'coverage', 'tokenReference'] as const) {
    if (canonicalJson(artifact.payload[field]) !== canonicalJson(pack[field])) throw new Error(`Reference demo differs from retained evidence: ${field}.`);
  }
  await verifyEvidenceFiles(root, pack);
}

async function validatePublication(value: unknown, options: PublicationOptions): Promise<ResearchArtifact> {
  const artifact = validateArtifact(value, { requireSaleable: true, requireFreshCoverage: true, allowReferenceDemo: options.allowReferenceDemo === true, now: options.now });
  if (artifact.payload.generation.method === 'reference-reviewed') await verifyReferenceDemoEvidence(artifact, options.evidenceRoot);
  return artifact;
}

async function writeDurable(path:string,content:string):Promise<void>{const h=await open(path,'wx',0o600);try{await h.writeFile(content);await h.sync();}finally{await h.close();}}
/** Immutable report first, then atomic offer pointer. Existing purchases retain report bytes. */
export async function publishArtifact(directory:string,value:unknown,options:PublicationOptions={}):Promise<{artifactPath:string;pointerPath:string}>{
  const artifact=await validatePublication(value,options);await mkdir(directory,{recursive:true});
  const artifactPath=join(directory,`${artifact.artifactId}.json`);const bytes=canonicalJson(artifact)+'\n';
  try{await writeDurable(artifactPath,bytes);}catch(error:any){if(error.code!=='EEXIST'||await readFile(artifactPath,'utf8')!==bytes)throw error;}
  const pointerPath=join(directory,'current.json'),temporary=join(directory,`.publish-${randomUUID()}.tmp`);
  await writeDurable(temporary,JSON.stringify({status:'published',artifactId:artifact.artifactId,artifactHash:artifact.artifactHash,publishedAt:new Date().toISOString(),artifactFile:`${artifact.artifactId}.json`,provenance:researchOfferProvenance(artifact)})+'\n');
  try{await rename(temporary,pointerPath);}catch(error){await unlink(temporary).catch(()=>{});throw error;}
  return{artifactPath,pointerPath};
}
export async function withdrawOffer(directory:string,reason:string):Promise<void>{
  await mkdir(directory,{recursive:true});const temporary=join(directory,`.withdraw-${randomUUID()}.tmp`);
  await writeDurable(temporary,JSON.stringify({status:'withdrawn',reason,checkedAt:new Date().toISOString()})+'\n');await rename(temporary,join(directory,'current.json'));
}
export async function loadPublishedArtifact(directory:string,options:PublicationOptions={}):Promise<ResearchArtifact>{
  const pointer=JSON.parse(await readFile(join(directory,'current.json'),'utf8'));
  if(pointer.status!=='published'||!/^nvda-[a-f0-9]{64}\.json$/.test(pointer.artifactFile))throw new Error('No saleable research revision is published.');
  const artifact=await validatePublication(JSON.parse(await readFile(join(directory,pointer.artifactFile),'utf8')),options);
  if(artifact.payload.generation.method==='reference-reviewed'&&canonicalJson(pointer.provenance)!==canonicalJson(researchOfferProvenance(artifact)))throw new Error('Reference demo publication lacks its explicit dated-snapshot disclosure.');
  if(artifact.artifactId!==pointer.artifactId||artifact.artifactHash!==pointer.artifactHash)throw new Error('Research offer pointer mismatch.');return artifact;
}
