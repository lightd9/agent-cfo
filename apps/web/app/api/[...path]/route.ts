import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function forward(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  try {
    const upstream = process.env.AGENT_API_URL ?? 'http://localhost:3001';
    const route = (await context.params).path.map((part) => encodeURIComponent(part)).join('/');
    const target = new URL(`/api/${route}${request.nextUrl.search}`, upstream);
    const headers = new Headers();
    for (const name of ['content-type', 'authorization', 'x-payment', 'payment-signature', 'x402-payment', 'x-settlement-transaction']) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const actionToken = request.headers.get('x-agent-token');
    if (actionToken) headers.set('x-agent-token', actionToken);

    const response = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
      cache: 'no-store',
      signal: AbortSignal.timeout(45_000),
    });
    const responseHeaders = new Headers({ 'content-type': response.headers.get('content-type') ?? 'application/json' });
    const paymentRequired = response.headers.get('payment-required');
    if (paymentRequired) responseHeaders.set('payment-required', paymentRequired);
    return new Response(await response.arrayBuffer(), { status: response.status, headers: responseHeaders });
  } catch {
    return Response.json({ error: 'Agent service unavailable. Check the backend connection and retry.' }, { status: 502 });
  }
}

export const GET = forward;
export const POST = forward;
