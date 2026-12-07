#!/usr/bin/env node
// node --env-file-if-exists=.env --import tsx scripts/refresh-research.mjs --publish
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { retrieveEvidence, verifyEvidenceFiles } from '../apps/agent/src/research/evidence.ts';
import { generateResearch } from '../apps/agent/src/research/writer.ts';
import { publishArtifact, withdrawOffer } from '../apps/agent/src/research/publication.ts';
import { canonicalJson } from '../apps/agent/src/research/contract.ts';
const root=fileURLToPath(new URL('..',import.meta.url));
const args=new Set(process.argv.slice(2));
if([...args].some(a=>!['--publish','--evidence-only','--saved-evidence'].includes(a)))throw new Error('Supported flags: --publish, --evidence-only, --saved-evidence');
const directory=resolve(process.env.RESEARCH_PUBLICATION_DIR||join(root,'.private','research'));
const packFile=join(root,'docs','research','evidence-pack.json');
try{
  // Withdraw before a refresh. Source/model failure never leaves an obsolete offer active.
  if(args.has('--publish'))await withdrawOffer(directory,'A deliberate evidence refresh is in progress; prior purchases remain available.');
  const pack=args.has('--saved-evidence')?JSON.parse(await readFile(packFile,'utf8')):await retrieveEvidence(root);
  await verifyEvidenceFiles(root,pack);
  await mkdir(join(root,'docs','research'),{recursive:true});
  if(!args.has('--saved-evidence'))await writeFile(packFile,JSON.stringify(pack,null,2)+'\n');
  if(args.has('--evidence-only')){console.log(JSON.stringify({status:'evidence-retained',facts:pack.facts.length,sources:pack.sources.length,latestFinancialDisclosure:pack.coverage.latestFinancialDisclosure,latestFilingDate:pack.coverage.latestFilingDate}));process.exit(0);}
  // Compatible-provider headers are explicit process config, never browser settings.
  const extraHeaders=process.env.OPENAI_RESEARCH_EXTRA_HEADERS?JSON.parse(process.env.OPENAI_RESEARCH_EXTRA_HEADERS):{};
  const artifact=await generateResearch(pack,{revision:`nvda-${new Date().toISOString()}`,extraHeaders,
    inputUsdPerMillion:process.env.OPENAI_INPUT_USD_PER_MILLION?Number(process.env.OPENAI_INPUT_USD_PER_MILLION):undefined,
    outputUsdPerMillion:process.env.OPENAI_OUTPUT_USD_PER_MILLION?Number(process.env.OPENAI_OUTPUT_USD_PER_MILLION):undefined});
  const candidatePath=join(root,'docs','research',`generated-${artifact.artifactHash}.json`);
  await writeFile(candidatePath,canonicalJson(artifact)+'\n',{flag:'wx'});
  const published=args.has('--publish')?await publishArtifact(directory,artifact):null;
  console.log(JSON.stringify({status:published?'published':'candidate-validated',artifactId:artifact.artifactId,artifactHash:artifact.artifactHash,candidatePath,...published,generation:artifact.payload.generation}));
}catch(error){console.error(error instanceof Error?error.message:'Research refresh failed.');process.exitCode=1;}
