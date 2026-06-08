/**
 * Simple async queue with configurable delay between requests.
 * Prevents rate-limit bans from external APIs.
 */

export class RateLimiter {
  private delayMs: number;
  private jitterMs: number;
  private lastRequestTime: number = 0;

  constructor(delayMs: number = 200, jitterMs: number = 300) {
    this.delayMs = delayMs;
    this.jitterMs = jitterMs;
  }

  async throttle(): Promise<void> {
    const now = Date.now();
    const elapsed = now - this.lastRequestTime;
    const wait = this.delayMs + Math.random() * this.jitterMs;
    if (elapsed < wait) {
      await new Promise((r) => setTimeout(r, wait - elapsed));
    }
    this.lastRequestTime = Date.now();
  }

  async fetch(url: string, init?: RequestInit): Promise<Response> {
    await this.throttle();
    const res = await fetch(url, init);
    return res;
  }
}
