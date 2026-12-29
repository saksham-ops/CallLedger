export type Bar = { day: string; high: number; low: number; close: number };
export type Prices = { price: number; name: string; currency: string; bars: Bar[] };

const HOSTS = process.env.PRICE_HOST
  ? [process.env.PRICE_HOST]
  : ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];

export function cleanSymbol(s: string) {
  let t = s.trim().toUpperCase();
  if (!/\.(NS|BO)$/.test(t)) t += '.NS';
  if (!/^[A-Z0-9&-]{1,20}\.(NS|BO)$/.test(t)) {
    throw new Error(`"${s}" is not a valid NSE or BSE symbol. Use a form like HDFCBANK.NS or 500180.BO.`);
  }
  return t;
}

export function istDay(d: Date | number = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

export async function getPrices(symbol: string, maxAge = 300): Promise<Prices> {
  let err = 'no answer';
  for (const h of HOSTS) {
    try {
      const r = await fetch(`${h}/v8/finance/chart/${encodeURIComponent(symbol)}?range=1y&interval=1d`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(8000),
        ...(maxAge ? { next: { revalidate: maxAge } } : { cache: 'no-store' as const }),
      });
      if (r.status === 404) throw new Error(`No price data found for ${symbol}`);
      if (!r.ok) throw new Error(`price source returned ${r.status}`);
      const res = (await r.json())?.chart?.result?.[0];
      const price = res?.meta?.regularMarketPrice;
      if (typeof price !== 'number') throw new Error(`No price data found for ${symbol}`);
      const quote = res.indicators?.quote?.[0] || {};
      const bars: Bar[] = [];
      (res.timestamp || []).forEach((t: number, i: number) => {
        const [high, low, close] = [quote.high?.[i], quote.low?.[i], quote.close?.[i]];
        if (high == null || low == null || close == null) return;
        const day = istDay(t * 1000);
        if (bars.length && bars[bars.length - 1].day === day) bars.pop();
        bars.push({ day, high, low, close });
      });
      return { price, name: res.meta.longName || res.meta.shortName || symbol, currency: res.meta.currency || 'INR', bars };
    } catch (e) {
      err = e instanceof Error ? e.message : String(e);
    }
  }
  throw new Error(err);
}
