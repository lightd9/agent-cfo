import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { sha256, type EvidenceSource, type ResearchFact, type ResearchPayload } from './contract.ts';
import { isWeekendFreeze } from '../../../../packages/cfo/src/risk.ts';

export const SUBMISSIONS_URL = 'https://data.sec.gov/submissions/CIK0001045810.json';
export const COMPANYFACTS_URL = 'https://data.sec.gov/api/xbrl/companyfacts/CIK0001045810.json';
type Filing = { form: string; date: string; period: string; accession: string; document: string };
export type EvidencePack = {
  evidenceCheckedAt: string; sources: EvidenceSource[]; facts: ResearchFact[];
  reportingPeriod: ResearchPayload['reportingPeriod']; coverage: ResearchPayload['coverage'];
  excerpts: Array<{ sourceId: string; text: string }>;
  tokenReference: ResearchPayload['tokenReference'];
};
export async function retrieveTokenReference(fetchImpl:typeof fetch=fetch):Promise<ResearchPayload['tokenReference']>{
  const sourceUrl='https://api.coinbase.com/v1/tokenized-stocks?include_zero_supply=false&page_size=500';
  const fallback:ResearchPayload['tokenReference']={status:'unavailable',navUsd:null,multiplier:null,sourceTimestamp:null,fetchedAt:new Date().toISOString(),sourceUrl,freezeStatus:isWeekendFreeze()?'frozen':'open',note:'NVDAc token telemetry is separate from NVIDIA business research. Token reference data was unavailable; no exchange share price or fresh NAV is invented.'};
  try{const r=await fetchImpl(sourceUrl,{signal:AbortSignal.timeout(8000),redirect:'error'});if(!r.ok)return fallback;const text=await r.text();if(text.length>2_000_000)return fallback;const token=JSON.parse(text).tokens?.find((v:any)=>v.symbol==='NVDAc');
    if(!token||!Number.isFinite(token.nav_price)||token.nav_price<=0||!Number.isFinite(token.multiplier)||token.multiplier<=0||!Number.isFinite(Date.parse(token.nav_price_updated_at))||Date.parse(token.nav_price_updated_at)>Date.now())return fallback;
    return{...fallback,status:'available',navUsd:token.nav_price,multiplier:token.multiplier,sourceTimestamp:token.nav_price_updated_at,fetchedAt:new Date().toISOString(),note:'Read-only Coinbase token-reference NAV and multiplier for NVDAc, captured at refresh. This is not an exchange quote for NVIDIA shares and is not evidence for business results. Freeze status describes the declared calendar, not proof of source liveness.'};
  }catch{return fallback;}
}
export function plainText(html: string): string {
  return html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n) => String.fromCodePoint(n[0].toLowerCase() === 'x' ? parseInt(n.slice(1),16) : Number(n)))
    .replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g,' ').trim();
}
export function filingRows(submissions: any): Filing[] {
  if (Number(submissions.cik) !== 1045810 || submissions.name !== 'NVIDIA CORP') throw new Error('Wrong SEC issuer.');
  const r = submissions.filings?.recent;
  if (!Array.isArray(r?.form)) throw new Error('Missing SEC recent submissions.');
  return r.form.map((form: string, i: number) => ({ form, date:r.filingDate[i],period:r.reportDate[i],accession:r.accessionNumber[i],document:r.primaryDocument[i] }));
}
function filingUrl(f: Filing): string { return `https://www.sec.gov/Archives/edgar/data/1045810/${f.accession.replaceAll('-','')}/${f.document}`; }
export async function fetchPublicSource(url: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !['www.sec.gov','data.sec.gov'].includes(u.hostname)) throw new Error('Source outside SEC allowlist.');
  for (let attempt = 0; attempt < 3; attempt++) {
    let response: Response;
    try { response = await fetchImpl(url, { headers: { 'User-Agent': process.env.SEC_USER_AGENT || 'AgentCFO research research@agentcfo.example', Accept:'application/json,text/html' }, signal: AbortSignal.timeout(20_000), redirect:'error' }); }
    catch { throw new Error('Official source unavailable or timed out; no new report was published.'); }
    if ((response.status === 429 || response.status >= 500) && attempt < 2) { await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1))); continue; }
    if (!response.ok) throw new Error(`Official source returned HTTP ${response.status}; no fallback dates fabricated.`);
    const reader = response.body?.getReader(); if (!reader) throw new Error('Empty source body.');
    const chunks: Uint8Array[]=[]; let total=0;
    for (;;) { const {done,value}=await reader.read(); if(done)break; total+=value.length; if(total>12_000_000){await reader.cancel();throw new Error('Official source exceeds bounded size.');} chunks.push(value); }
    return Buffer.concat(chunks).toString('utf8');
  }
  throw new Error('Official source retries exhausted.');
}
async function retain(root: string, id: string, title: string, url: string, body: string, attributes: Partial<EvidenceSource> = {}): Promise<EvidenceSource> {
  const hash = sha256(body); const file = join(root,'docs','research','sources',`${id}-${hash}.${url.endsWith('.json')?'json':'html'}`);
  await mkdir(join(root,'docs','research','sources'),{recursive:true});
  try { await writeFile(file,body,{flag:'wx'}); } catch(error:any) { if(error.code!=='EEXIST' || sha256(await readFile(file))!==hash) throw error; }
  return {id,title,url,sha256:hash,fetchedAt:new Date().toISOString(),publishedAt:null,reportPeriod:null,accession:null,kind:'sec-filing',retainedPath:relative(root,file).replaceAll('\\','/'),...attributes};
}
function numbers(row: string): number[] { return [...row.matchAll(/-?\d[\d,]*(?:\.\d+)?/g)].map(m=>Number(m[0].replaceAll(',',''))); }
/** Extract exact line items from the unaudited supplemental tables, never summary rounding. */
export function extractSupplementFacts(html: string, sourceId: string, currentEnd: string, priorEnd: string): ResearchFact[] {
  const all=plainText(html); const income=all.indexOf('CONDENSED CONSOLIDATED STATEMENTS OF INCOME');
  if(income<0)throw new Error('Required consolidated income table missing.');
  const t=all.slice(income); if(!/Three Months Ended Nine Months Ended/.test(t) || !/In millions, except per share data/.test(t)) throw new Error('Unsupported financial table layout/units.');
  function row(label: string, after: string, before: string): number[] {
    const start=t.indexOf(after); const end=t.indexOf(before,start+after.length);
    if(start<0||end<0)throw new Error(`Required reported field missing: ${label}`);
    const v=numbers(t.slice(start+after.length,end)); if(v.length!==4 || v.some(n=>!Number.isFinite(n)))throw new Error(`Ambiguous reported values: ${label}`);return v;
  }
  const revenue=row('revenue','Revenue $','Cost of revenue');
  const profit=row('gross profit','Gross profit','Operating expenses');
  const eps=row('diluted earnings per share','Diluted $','Weighted average shares');
  const cash=row('operating cash flow','Net cash provided by operating activities','Cash flows from investing activities');
  const common={ periodKind:'quarter' as const,periodStart:null,periodEnd:currentEnd,sourceIds:[sourceId] };
  const comp=(value:number)=>({value,periodStart:null,periodEnd:priorEnd,periodKind:'quarter' as const});
  const round=(value:number)=>Math.round(value*100)/100;
  return [
    {...common,id:'F_REVENUE',label:'Revenue (GAAP)',value:revenue[0]*1e6,unit:'USD',comparison:comp(revenue[1]*1e6),locator:'Condensed statements of income, Revenue; three months ended columns (USD millions)',basis:'reported',calculation:null},
    {...common,id:'F_REVENUE_GROWTH',label:'Revenue growth versus comparable prior-year quarter',value:round((revenue[0]/revenue[1]-1)*100),unit:'percent',comparison:null,locator:'Condensed statements of income, Revenue; current and prior-year three-month columns',basis:'calculated',calculation:`(${revenue[0]} / ${revenue[1]} - 1) * 100; rounded to two decimals`},
    {...common,id:'F_GROSS_MARGIN',label:'Gross margin (GAAP)',value:round(profit[0]/revenue[0]*100),unit:'percent',comparison:comp(round(profit[1]/revenue[1]*100)),locator:'Condensed statements of income, Gross profit / Revenue; three-month columns',basis:'calculated',calculation:`${profit[0]} / ${revenue[0]} * 100; comparison ${profit[1]} / ${revenue[1]} * 100; rounded to two decimals`},
    {...common,id:'F_EPS',label:'Diluted earnings per share (GAAP)',value:eps[0],unit:'USD/share',comparison:comp(eps[1]),locator:'Condensed statements of income, Net income per share: Diluted; three-month columns',basis:'reported',calculation:null},
    {...common,id:'F_OPERATING_CASH',label:'Net cash provided by operating activities',value:cash[0]*1e6,unit:'USD',comparison:comp(cash[1]*1e6),locator:'Condensed statements of cash flows, Net cash provided by operating activities; three-month columns (USD millions)',basis:'reported',calculation:null},
  ];
}
function excerpt(text: string, terms: string[], max=14000): string {
  const parts=[text.slice(0,6500)]; for(const term of terms){const i=text.toLowerCase().indexOf(term.toLowerCase());if(i>=0)parts.push(text.slice(Math.max(0,i-200),i+3500));}return parts.join('\n[section excerpt]\n').slice(0,max);
}
export async function retrieveEvidence(root: string, options: { fetchImpl?:typeof fetch } = {}): Promise<EvidencePack> {
  const read=(url:string)=>fetchPublicSource(url,options.fetchImpl);
  const subBody=await read(SUBMISSIONS_URL); const sub=JSON.parse(subBody); const rows=filingRows(sub);
  const latestPeriodic=rows.find(f=>f.form==='10-Q'||f.form==='10-K'); if(!latestPeriodic)throw new Error('No current periodic filing.');
  const relevant=rows.filter(f=>['10-Q','10-K','10-Q/A','10-K/A','8-K','8-K/A','NT 10-Q','NT 10-K'].includes(f.form) && f.date>=latestPeriodic.date);
  if(relevant.length>16)throw new Error('Disclosure pack exceeds reviewed extraction scope.');
  const sources=[await retain(root,'S_SUBMISSIONS','NVIDIA SEC recent submissions',SUBMISSIONS_URL,subBody,{kind:'sec-submissions'})];
  const companyBody=await read(COMPANYFACTS_URL); const company=JSON.parse(companyBody);
  if(Number(company.cik)!==1045810)throw new Error('Wrong companyfacts issuer.');
  sources.push(await retain(root,'S_COMPANYFACTS','NVIDIA SEC companyfacts (coverage may lag furnished earnings)',COMPANYFACTS_URL,companyBody,{kind:'sec-companyfacts'}));
  const docs:Array<{filing:Filing,source:EvidenceSource,body:string,text:string}>=[];
  for(const f of relevant){const url=filingUrl(f),body=await read(url);const source=await retain(root,`S_${f.accession.replaceAll('-','')}`,`NVIDIA ${f.form} filed ${f.date}`,url,body,{publishedAt:f.date,reportPeriod:f.period||null,accession:f.accession});sources.push(source);docs.push({filing:f,source,body,text:plainText(body)});}
  const earnings=docs.find(d=>d.filing.form==='8-K'&&/Item 2\.02\.?\s+Results of Operations/i.test(d.text));
  if(!earnings)throw new Error('Latest earnings release cannot be independently retrieved.');
  // The reviewed adapter expects an issuer supplemental table. New layouts fail closed.
  const links=[...earnings.body.matchAll(/href=["']([^"']+)["']/gi)].map(m=>m[1]);
  const suppLink=links.find(h=>/supplementalfinancial/i.test(h)); const cfoLink=links.find(h=>/cfocommentary/i.test(h)); const releaseLink=links.find(h=>/pr\.htm/i.test(h));
  if(!suppLink||!cfoLink||!releaseLink)throw new Error('New earnings layout needs reviewed extraction; current offer must be withdrawn.');
  const extras:Array<{source:EvidenceSource,body:string,text:string}>=[];
  for(const [id,link,title,kind]of [['S_EARNINGS',releaseLink,'Latest NVIDIA furnished earnings release','issuer-release'],['S_CFO',cfoLink,'Latest NVIDIA CFO commentary','issuer-supplement'],['S_SUPPLEMENT',suppLink,'Latest NVIDIA unaudited supplemental financial information','issuer-supplement']]as const){const url=new URL(link,earnings.source.url).href;const body=await read(url);const source=await retain(root,id,title,url,body,{kind,publishedAt:earnings.filing.date,accession:earnings.filing.accession});sources.push(source);extras.push({source,body,text:plainText(body)});}
  const supplement=extras.find(d=>d.source.id==='S_SUPPLEMENT')!;
  const period=supplement.text.match(/For the Quarter Ended\s+([A-Za-z]+ \d{1,2}, \d{4})/i)?.[1];
  if(!period)throw new Error('Missing current quarter date.');
  const end=new Date(`${period} UTC`).toISOString().slice(0,10);
  const headers=supplement.text.match(/Three Months Ended Nine Months Ended\s+([A-Za-z]+) (\d{1,2}),\s+([A-Za-z]+) (\d{1,2}),\s+[A-Za-z]+ \d{1,2},\s+[A-Za-z]+ \d{1,2},\s+(\d{4})\s+(\d{4})/);
  if(!headers)throw new Error('Comparable quarter dates missing.');
  const priorEnd=new Date(`${headers[3]} ${headers[4]}, ${headers[6]} UTC`).toISOString().slice(0,10);
  if(new Date(`${headers[1]} ${headers[2]}, ${headers[5]} UTC`).toISOString().slice(0,10)!==end)throw new Error('Contradictory reporting dates.');
  supplement.source.reportPeriod=end;
  const facts=extractSupplementFacts(supplement.body,'S_SUPPLEMENT',end,priorEnd);
  // Cross-check duplicate issuer tables and rounded headline to catch wrong columns/units.
  const release=extras.find(d=>d.source.id==='S_EARNINGS')!;
  const releaseFacts=extractSupplementFacts(release.body,'S_SUPPLEMENT',end,priorEnd);
  if(JSON.stringify(facts)!==JSON.stringify(releaseFacts))throw new Error('Issuer earnings and supplement disagree.');
  if(!release.text.includes(`$${(facts[0].value/1e9).toFixed(1)} billion`))throw new Error('Revenue scale disagrees with issuer headline.');
  const tokenReference=await retrieveTokenReference(options.fetchImpl);const now=new Date().toISOString();
  return {evidenceCheckedAt:now,sources,facts,reportingPeriod:{label:`Quarter ended ${end} (latest furnished results; unaudited)`,start:null,end,kind:'quarter'},coverage:{latestFinancialDisclosure:earnings.filing.date,latestFilingDate:relevant[0].date,latestFinancialAccession:earnings.filing.accession,incorporatedAccessions:relevant.map(f=>f.accession),unincorporatedDisclosures:[],status:'current-checked'},excerpts:[...docs.map(d=>({sourceId:d.source.id,text:excerpt(d.text,['NARRATIVE','material weaknesses','Other Events'],d.filing.form==='10-Q'?14000:18000)})),...extras.map(d=>({sourceId:d.source.id,text:excerpt(d.text,['Guarantees','Customer Concentration','Balance Sheet and Cash Flow','Outlook'],24000)}))],tokenReference};
}

export async function verifyEvidenceFiles(root:string,pack:EvidencePack):Promise<void>{
  for(const s of pack.sources)if(sha256(await readFile(join(root,s.retainedPath)))!==s.sha256)throw new Error(`Retained source checksum mismatch: ${s.id}`);
  const supplement=pack.sources.find(s=>s.id==='S_SUPPLEMENT');const revenue=pack.facts.find(f=>f.id==='F_REVENUE');
  if(!supplement||!revenue?.comparison)throw new Error('Missing numeric evidence.');
  const checked=extractSupplementFacts(await readFile(join(root,supplement.retainedPath),'utf8'),supplement.id,revenue.periodEnd,revenue.comparison.periodEnd);
  if(JSON.stringify(checked)!==JSON.stringify(pack.facts))throw new Error('Facts no longer match retained source tables.');
}
