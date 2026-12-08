#!/usr/bin/env node
/** Package the current working files without staging, committing or replacing the user's checkout. */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { ensurePrivateDirectory, writePrivateFile } from './lib/private-files.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const flags=new Set(process.argv.slice(2));
if([...flags].some(flag=>flag!=='--verify'))throw new Error('Supported flag: --verify (clean clone npm ci, source verification, production build).');
const rootFiles=['.env.example','.gitignore','.nvmrc','foundry.toml','package.json','package-lock.json','playwright.config.ts','render.yaml','README.md','remappings.txt'];
const trees=['.github/workflows','apps/agent/src','apps/web/app','apps/web/components','apps/web/lib','apps/web/public','packages','contracts','script','scripts','test','deployments','docs'];
const workspaceFiles=['apps/agent/package.json','apps/agent/tsconfig.json','apps/web/package.json','apps/web/tsconfig.json','apps/web/next.config.js','apps/web/postcss.config.mjs','apps/web/next-env.d.ts','apps/web/AGENTS.md','apps/web/vercel.json'];
const generatedRecords=new Set(['docs/RELEASE_SOURCE_MANIFEST.json','docs/CLEAN_RELEASE_EVIDENCE.md']);
const bannedSegments=new Set(['.git','.private','.aws','.codex','.agents','node_modules','.tools','data','dist','cache','artifacts','test-results','playwright-report','out']);
const allowedExtensions=new Set(['.ts','.tsx','.js','.jsx','.mjs','.cjs','.json','.css','.sol','.md','.yml','.yaml','.html','.htm','.woff','.woff2','.ttf','.otf','.jpg','.jpeg','.png','.webp','.svg','.ico','.txt']);
const sha=value=>createHash('sha256').update(value).digest('hex');
const normalize=value=>value.split(sep).join('/');
function safePath(name){
  const parts=name.split('/');
  if(parts.some(part=>part==='..'||bannedSegments.has(part)||part.startsWith('.next')||part.startsWith('~$'))||/\.(?:log|tmp|bak|tsbuildinfo|sqlite(?:-wal|-shm)?|db|key|pem|pfx|exe|dll|zip)$/i.test(name)||parts.some(part=>part.startsWith('.env')&&part!=='.env.example'))return false;
  return !generatedRecords.has(name);
}
const selected=new Set([...rootFiles,...workspaceFiles]);
function collect(directory){
  const absolute=resolve(root,directory);
  if(!existsSync(absolute))throw new Error(`Required release tree missing: ${directory}`);
  for(const item of readdirSync(absolute,{withFileTypes:true})){
    const name=`${directory}/${item.name}`;
    if(!safePath(name))continue;
    if(item.isSymbolicLink())throw new Error(`Release source must not be a link: ${name}`);
    if(item.isDirectory())collect(name);
    else if(item.isFile()){
      const extension=item.name.match(/\.[^.]+$/)?.[0].toLowerCase();
      // The legacy .docx guide and Office owner-lock file are not runnable release inputs.
      if(allowedExtensions.has(extension))selected.add(name);
    }
  }
}
trees.forEach(collect);
for(const name of selected)if(!safePath(name)||!lstatSync(resolve(root,name)).isFile())throw new Error(`Unsafe/missing release input: ${name}`);
const files=[...selected].sort().map(path=>{const body=readFileSync(resolve(root,path));return{path,bytes:body.length,sha256:sha(body)};});
const sourceSetHash=sha(JSON.stringify(files));
const stamp=new Date().toISOString().replace(/[:.]/g,'-');
const privateRoot=join(root,'.private');
if(!existsSync(privateRoot)||!lstatSync(privateRoot).isDirectory()||lstatSync(privateRoot).isSymbolicLink())throw new Error('Expected existing private workspace directory.');
const snapshot=join(privateRoot,`release-source-${stamp}`),clone=join(privateRoot,`release-check-${stamp}`);
for(const path of [snapshot,clone])if(!resolve(path).startsWith(resolve(privateRoot)+sep)||existsSync(path))throw new Error('Release output must be a new directory within the private workspace.');
ensurePrivateDirectory(snapshot);
const manifest={schemaVersion:'agent-cfo-release-source-v1',createdAt:new Date().toISOString(),sourceSetHash,fileCount:files.length,totalBytes:files.reduce((sum,file)=>sum+file.bytes,0),sourceDescription:'Curated current working-tree bytes, including modified/untracked implementation; not the root Git HEAD.',rootFiles,workspaceFiles,sourceTrees:trees,exclusions:['All environment files except blank .env.example','Private identities, signed buyer outboxes, owner/operator configuration, journals and accounting data','node_modules, .next*, caches, artifacts, test results and native tools','Office owner-lock files and the legacy non-runtime .docx guide','Generated release evidence records are external to the hashed input set'],files};
writeFileSync(join(root,'docs','RELEASE_SOURCE_MANIFEST.json'),JSON.stringify(manifest,null,2)+'\n');
for(const file of files){const body=readFileSync(resolve(root,file.path));if(sha(body)!==file.sha256)throw new Error(`Source changed during capture: ${file.path}`);const destination=resolve(snapshot,file.path);if(!destination.startsWith(snapshot+sep))throw new Error('Release destination escaped snapshot.');mkdirSync(dirname(destination),{recursive:true});writeFileSync(destination,body,{flag:'wx'});}
writeFileSync(join(snapshot,'docs','RELEASE_SOURCE_MANIFEST.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
// Generated evidence is excluded from the hashed input set, but belongs in the
// shipped source so README/HOSTING links never point at a missing document.
writeFileSync(join(snapshot,'docs','CLEAN_RELEASE_EVIDENCE.md'),'# Clean release reproduction evidence\n\nSource capture is complete. No completed verification result is recorded in this capture commit. Check the private release-result JSON for progress or failure. A successfully completed run writes its final record into the source snapshot and commits it separately as metadata; the verification clone intentionally remains at the original capture commit. Publish the source snapshot at releaseMetadataCommit, not the verification clone.\n',{flag:'wx'});
for(const file of files)if(sha(readFileSync(resolve(root,file.path)))!==file.sha256)throw new Error(`Source changed during capture: ${file.path}; snapshot retained for inspection.`);

// Never pass runtime/buyer/provider secrets into the clean verification process.
const verificationEnv=Object.fromEntries(Object.entries(process.env).filter(([name])=>/^(?:PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|USERPROFILE|APPDATA|LOCALAPPDATA|PROGRAMFILES|PROGRAMFILES\(X86\)|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE)$/i.test(name)));
Object.assign(verificationEnv,{CI:'true',NEXT_TELEMETRY_DISABLED:'1',MODE:'simulation',npm_config_audit:'false',npm_config_fund:'false'});
function run(program,args,cwd,{capture=false}={}){
  const result=spawnSync(program,args,{cwd,env:verificationEnv,encoding:'utf8',windowsHide:true,stdio:capture?'pipe':'inherit',maxBuffer:8_000_000});
  if(result.error)throw result.error;if(result.status!==0)throw new Error(`Release command failed (${result.status}): ${program} ${args.join(' ')}`);return result.stdout?.trim()??'';
}
run('git',['init','--initial-branch=codex/release-snapshot'],snapshot);
run('git',['config','core.autocrlf','false'],snapshot);
run('git',['add','--all'],snapshot);
run('git',['-c','user.name=Agent CFO Release Check','-c','user.email=release-check@localhost','-c','core.hooksPath=','commit','--no-verify','-m','Capture curated Agent CFO product delivery source'],snapshot,{capture:true});
const commit=run('git',['rev-parse','HEAD'],snapshot,{capture:true});
run('git',['-c','core.autocrlf=false','clone','--no-hardlinks','--no-local',snapshot,clone],privateRoot);
ensurePrivateDirectory(clone);
for(const file of files)if(sha(readFileSync(resolve(clone,file.path)))!==file.sha256)throw new Error(`Clean clone byte mismatch: ${file.path}`);
if(run('git',['rev-parse','HEAD'],clone,{capture:true})!==commit||run('git',['status','--porcelain=v1','--untracked-files=all'],clone,{capture:true})!=='')throw new Error('Release clone did not start at the exact clean snapshot commit.');
const result={schemaVersion:'agent-cfo-clean-release-v1',createdAt:new Date().toISOString(),snapshotPath:snapshot,clonePath:clone,commit,sourceSetHash,fileCount:files.length,node:process.version,npm:null,initialCloneClean:true,checks:[],sourceCheckout:'Preserved dirty; no root Git staging/commit/reset/stash or runtime store changes.'};
const resultPath=join(privateRoot,`release-result-${stamp}.json`);
function save(){writePrivateFile(resultPath,JSON.stringify(result,null,2)+'\n');}
function evidence(){
  const passed=flags.has('--verify')&&result.initialCloneClean&&result.lockfileUnchanged&&result.checks.length===4&&result.checks.every(check=>check.status==='passed');
  return [
    '# Clean release reproduction evidence','',
    passed?'The clean clone passed locked installation, source verification, production build and web smoke checks.':'This source was packaged into an initially clean clone. Installation, build and smoke checks were not run for this capture; no passing result is implied.','',
    `Source capture: ${manifest.createdAt}. Files: ${files.length}; bytes: ${manifest.totalBytes}. Source-set SHA-256: \`${sourceSetHash}\`.`,
    `Tested/source-capture commit: \`${commit}\`. Node: ${result.node}; npm: ${result.npm??'not invoked'}.`,'',
    '| Command | Result | Elapsed milliseconds |','| --- | --- | --- |',
    ...(result.checks.length?result.checks.map(check=>`| ${check.command} | ${check.status} | ${check.elapsedMs??'pending'} |`):['| Verification commands | Not run | — |']), '',
    `Initial clone clean: ${result.initialCloneClean}. Lockfile unchanged after verification: ${result.lockfileUnchanged??'not checked'}.`,
    `Tracked changes after build: ${result.gitStatusAfterBuild?.join(', ')||'none / build not run'}.`,'',
    'The generated manifest and this evidence document are outside the source hash input. This completed record is committed afterward as metadata only; its later commit is not presented as the commit on which build checks ran. The private result JSON records both commits. Publish the source snapshot at releaseMetadataCommit, not the verification clone (which intentionally preserves the original capture). The original working checkout is not staged, committed, reset or replaced. Private runtime configuration, identities, buyer requests and databases are excluded.','',
    'These local checks do not prove a permitted real model call, real facilitator settlement of a research order, a live buyer memo/worker outcome, public hosting, hosted restart/restore or real browser-wallet signing. See DELIVERY_EVIDENCE.md and HOSTING.md for the remaining gates.','',
  ].join('\n');
}
save();
if(flags.has('--verify')){
  const npm=process.platform==='win32'?join(dirname(process.execPath),'node_modules','npm','bin','npm-cli.js'):null;
  const npmRun=args=>npm?run(process.execPath,[npm,...args],clone):run('npm',args,clone);
  result.npm=npm?run(process.execPath,[npm,'--version'],clone,{capture:true}):run('npm',['--version'],clone,{capture:true});
  for(const args of [['ci','--no-audit','--no-fund'],['run','verify:release'],['run','build'],['run','test:web:smoke']]){
    const started=Date.now();const check={command:`npm ${args.join(' ')}`,startedAt:new Date().toISOString(),status:'running',elapsedMs:null};result.checks.push(check);save();
    try{npmRun(args);check.status='passed';}catch(error){check.status='failed';check.elapsedMs=Date.now()-started;save();throw error;}
    check.elapsedMs=Date.now()-started;save();
  }
  const lock=files.find(file=>file.path==='package-lock.json');
  if(sha(readFileSync(join(clone,'package-lock.json')))!==lock.sha256)throw new Error('Clean verification changed the locked dependency graph.');
  result.lockfileUnchanged=true;
  result.gitStatusAfterBuild=run('git',['status','--porcelain=v1','--untracked-files=all'],clone,{capture:true}).split('\n').filter(Boolean);
  save();
}
const completedEvidence=evidence();
writeFileSync(join(snapshot,'docs','CLEAN_RELEASE_EVIDENCE.md'),completedEvidence);
writeFileSync(join(root,'docs','CLEAN_RELEASE_EVIDENCE.md'),completedEvidence);
run('git',['add','--','docs/CLEAN_RELEASE_EVIDENCE.md'],snapshot);
run('git',['-c','user.name=Agent CFO Release Check','-c','user.email=release-check@localhost','-c','core.hooksPath=','commit','--no-verify','-m','Record source capture and clean verification evidence'],snapshot,{capture:true});
result.releaseMetadataCommit=run('git',['rev-parse','HEAD'],snapshot,{capture:true});
save();
console.log(JSON.stringify({...result,resultPath}));
