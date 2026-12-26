import { Inject, Injectable, OnApplicationShutdown } from '@nestjs/common';
import type { RateLimitName, RateLimits } from './rate-limits.js';

export const MAX_KEYS = 20_000;
const SWEEP_INTERVAL_MS = 60_000;

export interface RateLimitState {
  limit: number;
  remaining: number;
  resetSeconds: number;
  isExceeded: boolean;
}

interface Window {
  hits: number;
  endsAt: number;
}

@Injectable()
export class RateLimitCounter implements OnApplicationShutdown {
  private readonly counters = new Map<RateLimitName, Map<string, Window>>();
  private readonly sweeper = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS);

  constructor(@Inject('RateLimits') private readonly limits: RateLimits) {
    this.sweeper.unref();
  }

  hit(name: RateLimitName, key: string): RateLimitState {
    const now = performance.now();
    const windows = this.windowsOf(name);
    let window = windows.get(key);
    if (!window || window.endsAt <= now) {
      windows.delete(key);
      this.makeRoom(windows, now);
      window = { hits: 0, endsAt: now + this.limits[name].windowMs };
      windows.set(key, window);
    }
    window.hits += 1;
    return this.stateOf(name, window, now);
  }

  findExceeded(name: RateLimitName, key: string): RateLimitState | null {
    const now = performance.now();
    const window = this.counters.get(name)?.get(key);
    if (!window || window.endsAt <= now) {
      return null;
    }
    const next = this.stateOf(name, { ...window, hits: window.hits + 1 }, now);
    return next.isExceeded ? next : null;
  }

  onApplicationShutdown(): void {
    clearInterval(this.sweeper);
    this.counters.clear();
  }

  private stateOf(
    name: RateLimitName,
    { hits, endsAt }: Window,
    now: number,
  ): RateLimitState {
    const { limit } = this.limits[name];
    return {
      limit,
      remaining: Math.max(0, limit - hits),
      resetSeconds: Math.max(1, Math.ceil((endsAt - now) / 1000)),
      isExceeded: hits > limit,
    };
  }

  private windowsOf(name: RateLimitName): Map<string, Window> {
    let windows = this.counters.get(name);
    if (!windows) {
      windows = new Map();
      this.counters.set(name, windows);
    }
    return windows;
  }

  private makeRoom(windows: Map<string, Window>, now: number): void {
    if (windows.size < MAX_KEYS) {
      return;
    }
    this.dropExpired(windows, now);
    if (windows.size >= MAX_KEYS) {
      windows.delete(windows.keys().next().value!);
    }
  }

  private dropExpired(windows: Map<string, Window>, now: number): void {
    for (const [key, { endsAt }] of windows) {
      if (endsAt > now) {
        return;
      }
      windows.delete(key);
    }
  }

  private sweep(): void {
    const now = performance.now();
    for (const windows of this.counters.values()) {
      this.dropExpired(windows, now);
    }
  }
}
