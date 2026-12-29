import type { Bar } from './prices';

export type Levels = { side: 'BUY' | 'SELL'; entry: number; target: number; stop: number };
export type Hit = { kind: 'target_hit' | 'stop_hit'; price: number; day: string };

export function levelError(c: Levels): string | null {
  for (const n of [c.entry, c.target, c.stop]) {
    if (!Number.isFinite(n) || n <= 0) return 'Entry, target and stop must be numbers above zero.';
  }
  if (c.side === 'BUY' && !(c.stop < c.entry && c.entry < c.target)) {
    return 'For a BUY call, the stop must be below the entry and the target above it.';
  }
  if (c.side === 'SELL' && !(c.target < c.entry && c.entry < c.stop)) {
    return 'For a SELL call, the target must be below the entry and the stop above it.';
  }
  return null;
}

export function priceHit(c: Levels, high: number, low: number): Hit['kind'] | null {
  const stop = c.side === 'BUY' ? low <= c.stop : high >= c.stop;
  const target = c.side === 'BUY' ? high >= c.target : low <= c.target;
  // If one day touches both, count the stop. We cannot know the order, so take the worse result.
  if (stop) return 'stop_hit';
  if (target) return 'target_hit';
  return null;
}

// Daily bars only count after the day the levels were set, because part of that day came before them.
export function findHit(c: Levels, bars: Bar[], now: number, setDay: string, today: string): Hit | null {
  for (const b of bars) {
    if (b.day <= setDay) continue;
    const kind = priceHit(c, b.high, b.low);
    if (kind) return { kind, price: kind === 'stop_hit' ? c.stop : c.target, day: b.day };
  }
  const kind = priceHit(c, now, now);
  return kind ? { kind, price: now, day: today } : null;
}
