import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorkQueue, QueueFullError } from '../apps/agent/src/work-queue.ts';
test('public backlog is bounded and cannot block the independent operator lane', async () => {
  const payment = new WorkQueue(1), treasury = new WorkQueue(1);
  let release!: () => void;
  const blocked = payment.run(() => new Promise<void>(resolve => { release = resolve; }));
  await assert.rejects(payment.run(async () => {}), QueueFullError);
  assert.equal(await treasury.run(async () => 'operator complete'), 'operator complete');
  release(); await blocked;
});
test('failed work releases the lane and subsequent work still executes', async () => {
  const queue = new WorkQueue(3), order: number[] = [];
  const failure = queue.run(async () => { order.push(1); throw new Error('fixture failure'); });
  const next = queue.run(async () => { order.push(2); return 2; });
  await assert.rejects(failure, /fixture/); assert.equal(await next, 2); assert.deepEqual(order, [1, 2]);
});
