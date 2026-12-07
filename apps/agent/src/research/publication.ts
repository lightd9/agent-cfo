import { open, mkdir, readFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { canonicalJson, validateArtifact, type ResearchArtifact } from './contract.ts';

async function writeDurable(path:string,content:string):Promise<void>{const h=await open(path,'wx',0o600);try{await h.writeFile(content);await h.sync();}finally{await h.close();}}
/** Immutable report first, then atomic offer pointer. Existing purchases retain report bytes. */
export async function publishArtifact(directory:string,value:unknown):Promise<{artifactPath:string;pointerPath:string}>{
  const artifact=validateArtifact(value,{requireSaleable:true,requireFreshCoverage:true});await mkdir(directory,{recursive:true});
  const artifactPath=join(directory,`${artifact.artifactId}.json`);const bytes=canonicalJson(artifact)+'\n';
  try{await writeDurable(artifactPath,bytes);}catch(error:any){if(error.code!=='EEXIST'||await readFile(artifactPath,'utf8')!==bytes)throw error;}
  const pointerPath=join(directory,'current.json'),temporary=join(directory,`.publish-${randomUUID()}.tmp`);
  await writeDurable(temporary,JSON.stringify({status:'published',artifactId:artifact.artifactId,artifactHash:artifact.artifactHash,publishedAt:new Date().toISOString(),artifactFile:`${artifact.artifactId}.json`})+'\n');
  try{await rename(temporary,pointerPath);}catch(error){await unlink(temporary).catch(()=>{});throw error;}
  return{artifactPath,pointerPath};
}
export async function withdrawOffer(directory:string,reason:string):Promise<void>{
  await mkdir(directory,{recursive:true});const temporary=join(directory,`.withdraw-${randomUUID()}.tmp`);
  await writeDurable(temporary,JSON.stringify({status:'withdrawn',reason,checkedAt:new Date().toISOString()})+'\n');await rename(temporary,join(directory,'current.json'));
}
export async function loadPublishedArtifact(directory:string):Promise<ResearchArtifact>{
  const pointer=JSON.parse(await readFile(join(directory,'current.json'),'utf8'));
  if(pointer.status!=='published'||!/^nvda-[a-f0-9]{64}\.json$/.test(pointer.artifactFile))throw new Error('No saleable research revision is published.');
  const artifact=validateArtifact(JSON.parse(await readFile(join(directory,pointer.artifactFile),'utf8')),{requireSaleable:true,requireFreshCoverage:true});
  if(artifact.artifactId!==pointer.artifactId||artifact.artifactHash!==pointer.artifactHash)throw new Error('Research offer pointer mismatch.');return artifact;
}
