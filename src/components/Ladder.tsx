type P = { side: string; entry: number; target: number; stop: number; price: number | null };

export default function Ladder({ entry, target, stop, price }: P) {
  // Stop is always on the left and target on the right, for both BUY and SELL.
  const at = (n: number) => Math.max(0, Math.min(100, ((n - stop) / (target - stop)) * 100));
  const e = at(entry);
  return (
    <div className="ladder num" role="img" aria-label={`Stop ${stop}, entry ${entry}, target ${target}, price ${price ?? 'unknown'}`}>
      {price != null && <>
        <span className="now" style={{ left: `${Math.max(12, Math.min(88, at(price)))}%` }}>{price}</span>
        <span className="pin" style={{ left: `${at(price)}%` }} />
      </>}
      <div className="track">
        <i style={{ left: 0, width: `${e}%`, background: '#e9b4b0' }} />
        <i style={{ left: `${e}%`, right: 0, background: '#9fd3bd' }} />
      </div>
      <span className="lab" style={{ left: 0, color: 'var(--down)' }}>Stop {stop}</span>
      <span className="lab" style={{ right: 0, color: 'var(--up)' }}>Target {target}</span>
    </div>
  );
}
