export class QueueFullError extends Error {}
/** Each lane has a bounded backlog; unrelated workflows never share its tail. */
export class WorkQueue {
  private tail = Promise.resolve();
  private size = 0;
  constructor(private readonly capacity: number) {}
  run<T>(task: () => Promise<T>): Promise<T> {
    if (this.size >= this.capacity) return Promise.reject(new QueueFullError('Service queue is full. Retry later.'));
    this.size++;
    const result = this.tail.then(task);
    this.tail = result.then(() => undefined, () => undefined).finally(() => { this.size--; });
    return result;
  }
}
