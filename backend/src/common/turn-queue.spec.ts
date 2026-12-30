import { ImageServiceBusyException } from './exceptions/images/image-service-busy.exception.js';
import { TurnQueue } from './turn-queue.js';

const busy = () => new ImageServiceBusyException();

describe('TurnQueue', () => {
  it('runs one task at a time, in the order of the requests', async () => {
    const queue = new TurnQueue(5, busy);
    const events: string[] = [];
    const first = Promise.withResolvers<void>();
    const task = (name: string, wait?: Promise<void>) => async () => {
      events.push(`start ${name}`);
      await wait;
      events.push(`end ${name}`);
      return name;
    };

    const results = Promise.all([
      queue.run(task('a', first.promise)),
      queue.run(task('b')),
    ]);
    await new Promise((resolve) => setImmediate(resolve));
    expect(events).toEqual(['start a']);
    first.resolve();

    await expect(results).resolves.toEqual(['a', 'b']);
    expect(events).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  it('refuses a task once enough are waiting, then accepts again', async () => {
    const queue = new TurnQueue(2, busy);
    const gate = Promise.withResolvers<void>();
    const accepted = [1, 2, 3].map(() => queue.run(() => gate.promise));

    await expect(queue.run(() => Promise.resolve())).rejects.toThrow(
      ImageServiceBusyException,
    );
    gate.resolve();
    await Promise.all(accepted);
    await expect(queue.run(() => Promise.resolve('next'))).resolves.toBe(
      'next',
    );
  });

  it('keeps going after a task that fails', async () => {
    const queue = new TurnQueue(2, busy);
    const failed = queue.run(() => Promise.reject(new Error('broken')));
    const next = queue.run(() => Promise.resolve('next'));

    await expect(failed).rejects.toThrow('broken');
    await expect(next).resolves.toBe('next');
  });
});
