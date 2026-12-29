import Link from 'next/link';
import Ladder from '@/components/Ladder';
import { Form } from '@/components/Form';
import { requireAnalyst } from '@/lib/auth';
import { listCalls, STATUS } from '@/lib/calls';
import { runCheck } from '../actions';

export const maxDuration = 60;

export default async function Calls() {
  const a = await requireAnalyst();
  const calls = await listCalls(a.id);
  const groups = [
    ['Waiting for your review', calls.filter((c) => c.status === 'draft')],
    ['Live', calls.filter((c) => c.status === 'live')],
    ['Finished', calls.filter((c) => !['draft', 'live'].includes(c.status))],
  ] as const;
  return (
    <>
      <div className="row between" style={{ marginBottom: 20, alignItems: 'flex-start' }}>
        <h1>Your calls</h1>
        {groups[1][1].length > 0 && <Form action={runCheck}><button className="ghost">Check prices now</button></Form>}
      </div>
      {!calls.length && (
        <div className="panel">
          <h2>No calls yet</h2>
          <p>Connect Claude, then type something like this with your own stock and levels:</p>
          <p className="code">Draft a BUY call on HDFC Bank in CallLedger. Check the price first, then ask me for my entry, target, stop and reasons.</p>
          <Link className="btn" href="/app/connect">Connect Claude</Link>
        </div>
      )}
      {groups.map(([name, list]) => list.length > 0 && (
        <section key={name}>
          <h2>{name}</h2>
          <div className="panel list">
            {list.map((c) => (
              <Link className="call" key={c.id} href={`/app/calls/${c.id}`}>
                <div><b>{c.side} {c.company}</b><span className="small muted">{c.title}</span></div>
                <Ladder {...c} price={c.close_price ?? c.last_price} />
                <span className={`st ${c.status}`}>{STATUS[c.status]}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
