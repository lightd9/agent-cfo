export type ConfirmedAction = { kind: string; amountUsdc?: number; txHash: string };

export class ServiceError extends Error {
  constructor(message: string, readonly executions: ConfirmedAction[] = []) { super(message); }
}

export async function call(path: string, body?: unknown, actionToken?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (actionToken) headers['x-agent-token'] = actionToken;
  const response = await fetch(`/api/${path.replace(/^\//, '')}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: Object.keys(headers).length ? headers : undefined,
    body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store',
  });
  const result = await response.json();
  if (!response.ok) throw new ServiceError(result.error ?? `Request failed (${response.status})`,
    Array.isArray(result.executions) ? result.executions.filter((item: ConfirmedAction) =>
      typeof item.kind === 'string' && Number.isFinite(item.amountUsdc) && /^0x[0-9a-fA-F]{64}$/.test(item.txHash)) : []);
  return result;
}
