import { Injectable } from '@nestjs/common';

@Injectable()
export class ConsumedStatesService {
  private readonly expirations = new Map<string, number>();

  consume(state: string, expiresAt: number): boolean {
    const now = Date.now();
    for (const [consumed, expiry] of this.expirations) {
      if (expiry <= now) {
        this.expirations.delete(consumed);
      }
    }
    if (this.expirations.has(state)) {
      return false;
    }
    this.expirations.set(state, expiresAt);
    return true;
  }
}
