import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createArtifact, validateArtifact, hashPayload, canonicalJson, REFERENCE_DEMO_ARTIFACT_HASH, REFERENCE_DEMO_DISCLOSURE, researchOfferProvenance, type ResearchArtifact } from '../apps/agent/src/research/contract.ts';
import { extractSupplementFacts, verifyEvidenceFiles, retrieveEvidence, plainText, type EvidencePack } from '../apps/agent/src/research/evidence.ts';
import { generateResearch } from '../apps/agent/src/research/writer.ts';
import { publishArtifact, loadPublishedArtifact, withdrawOffer } from '../apps/agent/src/research/publication.ts';
import { publishReferenceDemo } from '../scripts/publish-reference-demo.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const reference=JSON.parse(await readFile(new URL('../docs/research/reference-brief.json',import.meta.url),'utf8')) as ResearchArtifact;
const pack=JSON.parse(await readFile(new URL('../docs/research/evidence-pack.json',import.meta.url),'utf8')) as EvidencePack;
function fixture(){const p=structuredClone(reference.payload);p.evidenceCheckedAt=new Date().toISOString();p.generatedAt=p.evidenceCheckedAt;p.generation={...p.generation,method:'openai',provider:'openai-compatible',model:'fixture-only',responseId:'fixture-response',apiOrigin:'https://fixture.invalid'};return createArtifact(p);}
const narrative=Object.fromEntries(['executiveSummary','bullCase','bearCase','risks','thesisChanges'].map(k=>[k,reference.payload[k]]));
function modelResponse(value:unknown=narrative){return new Response(JSON.stringify({id:'fixture-response',status:'completed',model:'fixture-only',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}],usage:{input_tokens:120,output_tokens:80}}),{status:200,headers:{'Content-Type':'application/json'}});}

test('retained primary sources independently reproduce every numeric fact and current furnished quarter',async()=>{
  await verifyEvidenceFiles(root,pack);assert.equal(pack.facts[0].value,115844000000);assert.equal(pack.facts[0].comparison?.value,57006000000);
  assert.equal(pack.facts[1].value,103.21);assert.equal(pack.facts[2].value,74.82);assert.equal(pack.facts[3].value,2.70);assert.equal(pack.facts[4].value,48253000000);
  assert.equal(pack.reportingPeriod.end,'2026-10-25');assert.equal(pack.coverage.latestFilingDate,'2026-12-04');
  const supplement=pack.sources.find(s=>s.id==='S_SUPPLEMENT')!;const html=await readFile(join(root,supplement.retainedPath),'utf8');
  assert.throws(()=>extractSupplementFacts(plainText(html).replaceAll('115,844','115,844 999'),'S_SUPPLEMENT','2026-10-25','2025-10-26'),/Ambiguous|required|values/i);
});
test('canonical hash survives object encoding changes and rejects edited report',()=>{
  assert.equal(hashPayload({b:2,a:[1,'x']}),hashPayload({a:[1,'x'],b:2}));assert.equal(canonicalJson(-0),'0');
  const a=structuredClone(reference);a.payload.facts[0].value+=1;assert.throws(()=>validateArtifact(a),/hash mismatch/);
  assert.throws(()=>canonicalJson({bad:undefined}),/finite JSON/);
});
test('editorial reference cannot masquerade as a generated saleable report',()=>{
  validateArtifact(reference);assert.throws(()=>validateArtifact(reference,{requireSaleable:true}),/real model generation/);
  const a=fixture();validateArtifact(a,{requireSaleable:true});
  assert.throws(()=>validateArtifact(a,{requireSaleable:true,requireFreshCoverage:true,now:new Date(Date.parse(a.payload.evidenceCheckedAt)+86_400_001)}),/twenty-four hours/);
  // Previously purchased reports remain schema/hash valid after the discovery check expires.
  validateArtifact(a,{requireSaleable:true,now:new Date(Date.parse(a.payload.evidenceCheckedAt)+86_400_001)});
});
test('unknown citations, unsupported numeric prose, incomparable periods and unseen disclosures fail closed',()=>{
  for(const change of [
    p=>{p.bullCase[0].sourceIds=['invented'];},p=>{p.executiveSummary[0].text='Revenue is 999 billion.';},
    p=>{p.facts[0].comparison.periodKind='annual';},p=>{p.coverage.unincorporatedDisclosures=['new material filing'];},
  ]){const p=structuredClone(fixture().payload);change(p);assert.throws(()=>validateArtifact({schemaVersion:'nvda-research-v1',artifactId:`nvda-${hashPayload(p)}`,artifactHash:hashPayload(p),payload:p},{requireSaleable:true}));}
});
test('source outage never falls back to an undated fabricated pack',async()=>{
  await assert.rejects(retrieveEvidence(root,{fetchImpl:(async()=>new Response('unavailable',{status:403}))as typeof fetch}),/HTTP 403/);
});
test('writer uses strict structured Responses and keeps numeric facts outside model control',async()=>{
  let requested:any;const a=await generateResearch(pack,{apiKey:'fixture-private-key',baseUrl:'https://fixture.invalid/v1',model:'fixture-only',revision:'fixture',fetchImpl:(async(url,options)=>{requested={url:String(url),body:JSON.parse(String(options?.body))};return modelResponse();})as typeof fetch});
  assert.equal(requested.url,'https://fixture.invalid/v1/responses');assert.equal(requested.body.text.format.strict,true);assert.equal(requested.body.store,false);
  assert.deepEqual(a.payload.facts,pack.facts);assert.equal(a.payload.generation.provider,'openai-compatible');assert.equal(a.payload.generation.estimatedCostUsd,null);
  const injection={...narrative,facts:[{value:999}],sources:[]};
  await assert.rejects(generateResearch(pack,{apiKey:'fixture-key',model:'fixture-only',revision:'fixture',fetchImpl:(async()=>modelResponse(injection))as typeof fetch}),/shape invalid/);
});
test('provider rejection, refusal, incomplete output and malformed generation cannot publish',async()=>{
  const rejected=new Response('{"error":{"code":"client_not_allowed","message":"fixture secret must never be logged"}}',{status:403});
  await assert.rejects(generateResearch(pack,{apiKey:'fixture-key',model:'fixture-only',revision:'fixture',fetchImpl:(async()=>rejected)as typeof fetch}),/HTTP 403 \(client_not_allowed\)/);
  for(const response of [new Response(JSON.stringify({status:'completed',id:'fixture',output:[{content:[{type:'refusal',refusal:'refused'}]}]})),new Response(JSON.stringify({status:'incomplete',id:'fixture',output:[]})),new Response('{bad json')]){
    await assert.rejects(generateResearch(pack,{apiKey:'fixture-key',model:'fixture-only',revision:'fixture',fetchImpl:(async()=>response)as typeof fetch}));
  }
  await assert.rejects(generateResearch({...pack,coverage:{...pack.coverage,status:'incomplete'}},{apiKey:'fixture-key',model:'fixture-only',revision:'fixture',fetchImpl:(async()=>{throw new Error('must not call model');})as typeof fetch}),/Incomplete issuer/);
});
test('immutable publication, explicit withdrawal and old revision recovery remain separate',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'agent-cfo-research-'));
  try{
    const a=fixture();const published=await publishArtifact(dir,a);assert.equal((await loadPublishedArtifact(dir)).artifactHash,a.artifactHash);
    await publishArtifact(dir,a);await withdrawOffer(dir,'new filing could not be incorporated');await assert.rejects(loadPublishedArtifact(dir),/No saleable/);
    assert.equal(validateArtifact(JSON.parse(await readFile(published.artifactPath,'utf8'))).artifactHash,a.artifactHash);
    await writeFile(published.artifactPath,'tampered');await assert.rejects(publishArtifact(dir,a));
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('only explicit pinned reference demo opts out of live writer and discovery-age gates without changing provenance',()=>{
  const now=new Date(Date.parse(reference.payload.evidenceCheckedAt)+10*86_400_000);
  assert.equal(reference.artifactHash,REFERENCE_DEMO_ARTIFACT_HASH);
  assert.throws(()=>validateArtifact(reference,{requireSaleable:true,requireFreshCoverage:true,now}),/real model generation/);
  assert.deepEqual(validateArtifact(reference,{requireSaleable:true,requireFreshCoverage:true,allowReferenceDemo:true,now}),reference);
  assert.deepEqual(researchOfferProvenance(reference),{mode:'reviewed-reference-demo',generationMethod:'reference-reviewed',label:REFERENCE_DEMO_DISCLOSURE,freshness:'dated-fixed-snapshot'});
  for(const change of [p=>{p.revision='unreviewed-reference';},p=>{p.evidenceCheckedAt=p.generatedAt;},p=>{p.generation.responseId='pretend-response';},p=>{p.facts[0].value+=1;}]){
    const p=structuredClone(reference.payload);change(p);assert.throws(()=>validateArtifact(createArtifact(p),{requireSaleable:true,allowReferenceDemo:true,now}),/real model generation/);
  }
  const model=fixture();assert.throws(()=>validateArtifact(model,{requireSaleable:true,requireFreshCoverage:true,allowReferenceDemo:true,now:new Date(Date.parse(model.payload.evidenceCheckedAt)+86_400_001)}),/twenty-four hours/);
});

test('deliberate reference publication verifies retained evidence, requires runtime opt-in and keeps immutable recovery after withdrawal',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'agent-cfo-reference-demo-'));
  try{
    await assert.rejects(publishArtifact(dir,reference),/real model generation/);
    const published=await publishReferenceDemo({root,directory:dir});
    assert.equal(published.realModelGenerationCompleted,false);assert.equal(published.artifactHash,REFERENCE_DEMO_ARTIFACT_HASH);
    await assert.rejects(loadPublishedArtifact(dir),/real model generation/);
    const now=new Date(Date.parse(reference.payload.evidenceCheckedAt)+10*86_400_000);
    assert.deepEqual(await loadPublishedArtifact(dir,{allowReferenceDemo:true,now}),reference);
    const pointer=JSON.parse(await readFile(published.pointerPath,'utf8'));delete pointer.provenance;
    await writeFile(published.pointerPath,JSON.stringify(pointer));await assert.rejects(loadPublishedArtifact(dir,{allowReferenceDemo:true}),/disclosure|finite JSON/);
    await publishReferenceDemo({root,directory:dir});
    await withdrawOffer(dir,'demo withdrawn');await assert.rejects(loadPublishedArtifact(dir,{allowReferenceDemo:true}),/No saleable/);
    assert.deepEqual(validateArtifact(JSON.parse(await readFile(published.artifactPath,'utf8'))),reference);
    const wrongRoot=await mkdtemp(join(tmpdir(),'agent-cfo-missing-evidence-'));
    try{
      await assert.rejects(publishArtifact(dir,reference,{allowReferenceDemo:true,evidenceRoot:wrongRoot}));
      await mkdir(join(wrongRoot,'docs/research'),{recursive:true});await writeFile(join(wrongRoot,'docs/research/evidence-pack.json'),JSON.stringify(pack));
      const firstSource=join(wrongRoot,pack.sources[0].retainedPath);await mkdir(dirname(firstSource),{recursive:true});await writeFile(firstSource,'corrupted primary-source snapshot');
      await assert.rejects(publishArtifact(dir,reference,{allowReferenceDemo:true,evidenceRoot:wrongRoot}),/checksum mismatch/);
    }finally{await rm(wrongRoot,{recursive:true,force:true});}
  }finally{await rm(dir,{recursive:true,force:true});}
});
