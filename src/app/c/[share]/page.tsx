import { notFound } from 'next/navigation';
import Chart from '@/components/Chart';
import Ladder from '@/components/Ladder';
import { Call, COLS, STATUS } from '@/lib/calls';
import type { Analyst } from '@/lib/auth';
import { q } from '@/lib/db';
import { rs, when } from '@/lib/format';
import { getPrices, Prices } from '@/lib/prices';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ share: string }> }) {
  const [c] = await q<Call>(`select ${COLS} from calls where share_id = $1 and status <> 'draft'`, [(await params).share]);
  if (!c) notFound();
  const [a] = await q<Analyst>('select * from analysts where id = $1', [c.analyst_id]);
  const log = await q('select id, at, actor, what from history where call_id = $1 and is_public order by id', [c.id]);
  let p: Prices | null = null;
  try {
    p = await getPrices(c.symbol);
  } catch {}
  const done = c.status !== 'live';
  const price = done ? c.close_price : p?.price ?? c.last_price;
  return (
    <>
      {a.is_demo && <div className="demo">Demo page for a product test. This is not investment advice.</div>}
      <main className="wrap narrow">
        <p className="muted small">{a.name}. {a.sebi_reg}</p>
        <div className="row between"><h1>{c.side} {c.company}</h1><span className={`st ${c.status}`}>{STATUS[c.status]}</span></div>
        <p style={{ fontSize: 19 }}>{c.title}</p>
        <div className="levels">
          <div><span className="small muted">Entry</span><span className="num">{rs(c.entry)}</span></div>
          <div style={{ borderColor: 'var(--up)' }}><span className="small muted">Target</span><span className="num">{rs(c.target)}</span></div>
          <div style={{ borderColor: 'var(--down)' }}><span className="small muted">Stop</span><span className="num">{rs(c.stop)}</span></div>
          <div style={{ borderColor: 'var(--accent)' }}><span className="small muted">{done ? 'Closed at' : 'Price now'}</span><span className="num">{price == null ? 'Not available' : rs(price)}</span></div>
        </div>
        {done && <div className="panel"><strong>{c.close_note}</strong></div>}
        <div className="panel">
          <Ladder {...c} price={price} />
          {p && p.bars.length > 1 && <Chart bars={p.bars.map((b) => ({ day: b.day, close: b.close }))} entry={c.entry} target={c.target} stop={c.stop} />}
          <p className="small muted" style={{ margin: '10px 0 0' }}>
            {p ? 'One year of daily closing prices from Yahoo Finance. Prices may be delayed.' : 'The price chart is not available right now.'}
          </p>
        </div>
        <div className="panel">
          <h2>Reasons</h2><p className="prose">{c.thesis}</p>
          <h2>Risks</h2><p className="prose">{c.risks}</p>
          <h2>What would prove this wrong</h2><p className="prose" style={{ marginBottom: 0 }}>{c.wrong_if}</p>
        </div>
        <div className="panel">
          <h2>Record</h2>
          <ul className="log">{log.map((h) => <li key={h.id}><span className="small muted">{when(h.at)}</span><div>{h.what}</div></li>)}</ul>
          {!done && <p className="small muted" style={{ margin: '10px 0 0' }}>Valid until {c.valid_until}. Prices are checked every trading day.</p>}
        </div>
        <p className="small muted">{a.disclosure}</p>
      </main>
    </>
  );
}
