import { setTimeout as delay } from 'node:timers/promises';
import { http, type HttpTransport, type HttpTransportConfig } from 'viem';

/** One request-start gate shared by every treasury client, including retries. */
export function createTreasuryRpcTransport(url: string, fetchFn?: HttpTransportConfig['fetchFn']): () => HttpTransport {
  let queue = Promise.resolve();
  let nextStart = 0;
  async function beforeRequest() {
    const slot = queue.then(async () => {
      const wait = nextStart - performance.now();
      if (wait > 0) await delay(wait);
      nextStart = performance.now() + 150;
    });
    // A failed/aborted request must never prevent the next request from starting.
    queue = slot.catch(() => {});
    await slot;
  }
  return () => http(url, {
    timeout: 10_000,
    retryCount: 1,
    retryDelay: 1_200,
    onFetchRequest: beforeRequest,
    ...(fetchFn ? { fetchFn } : {}),
  });
}
