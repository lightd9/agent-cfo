import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import { readFileSync } from 'node:fs';
import { GET } from '../apps/web/app/api/brief/sample/route.ts';
import { validateArtifact, hashPayload, researchOfferProvenance } from '../apps/agent/src/research/contract.ts';

const reference = JSON.parse(readFileSync(new URL('../docs/research/reference-brief.json', import.meta.url), 'utf8'));
const demoOffer = { artifactId: reference.artifactId, artifactHash: reference.artifactHash, evidenceCheckedAt: reference.payload.evidenceCheckedAt, provenance: researchOfferProvenance(reference) };

function configure(t: TestContext, upstream?: string) {
  const previous = process.env.AGENT_API_URL;
  if (upstream === undefined) delete process.env.AGENT_API_URL;
  else process.env.AGENT_API_URL = upstream;
  t.after(() => {
    if (previous === undefined) delete process.env.AGENT_API_URL;
    else process.env.AGENT_API_URL = previous;
  });
}

async function publicUpstream(t: TestContext, status: number, body: unknown) {
  const requests: { path?: string; headers: IncomingHttpHeaders }[] = [];
  const server = createServer((request, response) => {
    requests.push({ path: request.url, headers: request.headers });
    response.writeHead(status, { 'content-type': 'application/json', 'payment-required': 'fixture-private-challenge', 'set-cookie': 'fixture-private-cookie' });
    response.end(JSON.stringify(body));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  configure(t, `http://127.0.0.1:${address.port}`);
  return requests;
}

async function expectSavedReference() {
  const response = await GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.has('payment-required'), false);
  assert.equal(response.headers.has('set-cookie'), false);
  const result = await response.json();
  assert.equal(result.sampleSource, 'saved-reference');
  assert.equal(result.saleAvailable, false);
  assert.deepEqual(result.sample, reference);
  assert.equal(validateArtifact(result.sample).artifactHash, hashPayload(reference.payload));
  assert.equal(result.sample.payload.generation.method, 'reference-reviewed');
  assert.equal(result.sample.payload.evidenceCheckedAt, '2026-12-07T12:36:44.872Z');
  assert.equal(result.sample.payload.generatedAt, '2026-12-07T12:37:53.802Z');
  return result;
}

test('public sample remains readable with unchanged dates, citations and hash when no API is configured', async t => {
  configure(t);
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('No upstream call expected.'); });
  await expectSavedReference();
  assert.equal(fetch.mock.callCount(), 0);
});

test('an unavailable API cannot advertise sales or leak its diagnostics into the saved sample', async t => {
  const requests = await publicUpstream(t, 503, { error: 'fixture-private-provider-diagnostic', saleAvailable: true });
  const result = await expectSavedReference();
  assert.equal(requests.length, 1);
  assert.equal(JSON.stringify(result).includes('fixture-private'), false);
});

test('the public route uses an available checked upstream sample and its explicit sale status without forwarding private fields', async t => {
  const requests = await publicUpstream(t, 200, {
    sample: { ...reference, recoveryToken: 'fixture-private-recovery' }, saleAvailable: true, offer: demoOffer,
    operatorToken: 'fixture-private-operator', label: 'unchecked upstream label',
  });
  const response = await GET();
  const result = await response.json();
  assert.equal(result.sampleSource, 'upstream');
  assert.equal(result.saleAvailable, true);
  assert.deepEqual(result.offer,demoOffer);
  assert.deepEqual(result.sample, reference);
  assert.equal(requests[0].path, '/api/brief/sample');
  assert.equal(requests[0].headers.authorization, undefined);
  assert.equal(requests[0].headers['x-agent-token'], undefined);
  assert.equal(requests[0].headers['payment-signature'], undefined);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.has('payment-required'), false);
  assert.equal(response.headers.has('set-cookie'), false);
  assert.equal(JSON.stringify(result).includes('fixture-private'), false);
  assert.notEqual(result.label, 'unchecked upstream label');
});

test('unlabelled or misleading offers never advertise the reference as newly generated current research', async t => {
  const body={sample:reference,saleAvailable:true,offer:structuredClone(demoOffer)};
  await publicUpstream(t,200,body);
  for(const change of [v=>{delete v.offer;},v=>{v.offer.artifactHash='f'.repeat(64);v.offer.artifactId=`nvda-${v.offer.artifactHash}`;},v=>{v.offer.provenance.label='Fresh AI-generated research';},v=>{v.offer.provenance.mode='model-generated';v.offer.provenance.generationMethod='openai';v.offer.provenance.freshness='current-discovery-check';},v=>{v.offer.evidenceCheckedAt=new Date().toISOString();}]){
    const altered=structuredClone(body);change(altered);
    const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json(altered));
    try{const result=await(await GET()).json();assert.equal(result.saleAvailable,false);assert.equal(result.offer,null);assert.deepEqual(result.sample,reference);}finally{fetch.mock.restore();}
  }
});

test('an available sample never treats a truthy string as live sale availability', async t => {
  await publicUpstream(t, 200, { sample: reference, saleAvailable: 'true' });
  const result = await (await GET()).json();
  assert.equal(result.sampleSource, 'upstream');
  assert.equal(result.saleAvailable, false);
});

test('a corrupt upstream report falls back to the checked public revision rather than replacing its content', async t => {
  const altered = structuredClone(reference);
  altered.payload.facts[0].value += 1;
  await publicUpstream(t, 200, { sample: altered, saleAvailable: true });
  await expectSavedReference();
});

test('fetch failures are bounded and conceal private configuration while leaving the sample accessible', async t => {
  configure(t, 'https://fixture-api.invalid');
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, options: RequestInit) => {
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    throw new Error('fixture-private-provider-diagnostic');
  });
  const result = await expectSavedReference();
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(JSON.stringify(result).includes('fixture-private'), false);
});
