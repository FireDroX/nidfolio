import { ImageServiceBusyException } from '../common/exceptions/images/image-service-busy.exception.js';

export class TurnQueue {
  private pending = 0;
  private last: Promise<void> = Promise.resolve();

  constructor(private readonly maxWaiting: number) {}

  async run<T>(work: () => Promise<T>): Promise<T> {
    if (this.pending > this.maxWaiting) {
      throw new ImageServiceBusyException();
    }
    this.pending += 1;
    const previous = this.last;
    const turn = Promise.withResolvers<void>();
    this.last = turn.promise;
    try {
      await previous;
      return await work();
    } finally {
      this.pending -= 1;
      turn.resolve();
    }
  }
}
