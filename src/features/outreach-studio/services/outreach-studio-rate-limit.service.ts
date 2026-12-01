import "server-only";

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;

type Bucket = { count: number; windowStart: number };

const buckets = new Map<string, Bucket>();

export class OutreachStudioRateLimitError extends Error {
  constructor() {
    super("Te veel generatieverzoeken. Wacht even en probeer opnieuw.");
    this.name = "OutreachStudioRateLimitError";
  }
}

export function assertOutreachStudioRateLimit(userId: string): void {
  const now = Date.now();
  const bucket = buckets.get(userId);

  if (!bucket || now - bucket.windowStart > WINDOW_MS) {
    buckets.set(userId, { count: 1, windowStart: now });
    return;
  }

  if (bucket.count >= MAX_PER_WINDOW) {
    throw new OutreachStudioRateLimitError();
  }

  bucket.count += 1;
}

const recentGenerations = new Map<string, { at: number; resultKey: string }>();

export function assertOutreachStudioDedupe(
  fingerprint: string,
  windowMs = 5_000,
): void {
  const now = Date.now();
  const existing = recentGenerations.get(fingerprint);
  if (existing && now - existing.at < windowMs) {
    throw new OutreachStudioRateLimitError();
  }
  recentGenerations.set(fingerprint, { at: now, resultKey: fingerprint });
}