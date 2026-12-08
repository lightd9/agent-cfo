import { FetchRequest, JsonRpcProvider } from 'ethers';
import { setTimeout as delay } from 'node:timers/promises';

// A verification command makes many independent reads. Pace the actual HTTP
// primitive (including network detection) so Promise.all cannot burst a public
// endpoint. Only explicit throttling is retried; contract reverts stay failures.
export class VerificationProvider extends JsonRpcProvider {
  #queue = Promise.resolve();
  #nextStart = 0;
  #spacing;
  #backoff;
  constructor(url, { spacingMs = 150, retryDelayMs = 1200 } = {}) {
    const connection = new FetchRequest(url);
    connection.timeout = 20_000;
    connection.retryFunc = async () => false;
    super(connection, undefined, { cacheTimeout: -1, batchMaxCount: 1 });
    this.#spacing = spacingMs;
    this.#backoff = retryDelayMs;
  }
  async #request(payload) {
    const request = this._getConnection();
    request.body = JSON.stringify(payload);
    request.setHeader('content-type', 'application/json');
    const deadline = setTimeout(() => request.cancel(), 20_000);
    try {
      const response = await request.send();
      response.assertOk();
      const result = response.bodyJson;
      return Array.isArray(result) ? result : [result];
    } finally { clearTimeout(deadline); }
  }
  _send(payload) {
    const run = this.#queue.then(async () => {
      for (let attempt = 0; ; attempt++) {
        if (this.destroyed) throw new Error('Verification provider is closed.');
        await delay(Math.max(0, this.#nextStart - Date.now()));
        try {
          const results = await this.#request(payload);
          if (!results.some(result => result.error?.code === -32007) || attempt >= 3) return results;
        } catch (error) {
          if (error.response?.statusCode !== 429 || attempt >= 3) throw error;
        } finally {
          // Pace from completion: transport/event-loop delays must not consume
          // the gap and let the next queued request burst immediately after it.
          this.#nextStart = Date.now() + this.#spacing;
        }
        await delay(this.#backoff * (attempt + 1));
      }
    });
    this.#queue = run.catch(() => {});
    return run;
  }
}
