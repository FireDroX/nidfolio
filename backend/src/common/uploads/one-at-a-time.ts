import { UploadInProgressException } from '../exceptions/projects/upload-in-progress.exception.js';

export class OneAtATime {
  private readonly busy = new Set<number>();

  async run<T>(userId: number, work: () => Promise<T>): Promise<T> {
    if (this.busy.has(userId)) {
      throw new UploadInProgressException();
    }
    this.busy.add(userId);
    try {
      return await work();
    } finally {
      this.busy.delete(userId);
    }
  }
}
