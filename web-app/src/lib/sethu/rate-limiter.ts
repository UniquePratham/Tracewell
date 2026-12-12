export class SethuRateLimiter {
  private timestamps: number[] = [];
  private pausedUntilMs = 0;

  constructor(
    private readonly maxRequestsPerMinute = 50,
    private readonly windowMs = 60_000
  ) {}

  pauseFor(seconds: number): void {
    const until = Date.now() + Math.max(1, seconds) * 1000;
    if (until > this.pausedUntilMs) {
      this.pausedUntilMs = until;
    }
  }

  getPausedUntil(): Date | null {
    if (this.pausedUntilMs <= Date.now()) return null;
    return new Date(this.pausedUntilMs);
  }

  getRequestsInWindow(): number {
    const cutoff = Date.now() - this.windowMs;
    this.timestamps = this.timestamps.filter((t) => t > cutoff);
    return this.timestamps.length;
  }

  async acquire(): Promise<void> {
    while (true) {
      const now = Date.now();
      if (this.pausedUntilMs > now) {
        const waitMs = this.pausedUntilMs - now;
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      const cutoff = now - this.windowMs;
      this.timestamps = this.timestamps.filter((t) => t > cutoff);
      if (this.timestamps.length < this.maxRequestsPerMinute) {
        this.timestamps.push(now);
        return;
      }
      const oldest = this.timestamps[0];
      const waitMs = Math.max(100, oldest + this.windowMs - now + 25);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
}
