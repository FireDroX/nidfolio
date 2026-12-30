import type { HttpException } from '@nestjs/common';

export class TurnQueue {
  private pending = 0;
  private last: Promise<void> = Promise.resolve();

  constructor(
    private readonly maxWaiting: number,
    private readonly busy: () => HttpException,
  ) {}

  async run<T>(work: () => Promise<T>): Promise<T> {
    if (this.pending > this.maxWaiting) {
      throw this.busy();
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
