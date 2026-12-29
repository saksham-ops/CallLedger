import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Form } from '@/components/Form';
import Ladder from '@/components/Ladder';
import { requireAnalyst } from '@/lib/auth';
import { Call, getCall, STATUS } from '@/lib/calls';
import { q } from '@/lib/db';
import { when } from '@/lib/format';
import { endCall, removeDraft, saveCall } from '../../../actions';

export const maxDuration = 60;

export default async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireAnalyst();
  let c: Call;
  try {
    c = await getCall(a.id, Number((await params).id));
  } catch {
    notFound();
  }
  const log = await q('select * from history where call_id = $1 order by id desc', [c.id]);
  const draft = c.status === 'draft';
  const live = c.status === 'live';
  return (
    <>
      <div className="row between">
        <h1>{c.side} {c.company}</h1>
        <span className={`st ${c.status}`}>{STATUS[c.status]}</span>
      </div>
      {draft && <p className="muted">Only you can see this draft. Check every line before you publish, because it goes out under your name.</p>}
      {!draft && <p><a href={`/c/${c.share_id}`} target="_blank">Open the client page</a></p>}
      <div className="panel"><Ladder {...c} price={c.close_price ?? c.last_price} /></div>
      {(draft || live) && (
        <div className="panel">
          <Form action={saveCall} key={c.updated_at.toISOString()}>
            <input type="hidden" name="id" value={c.id} />
            <div className="g3">
              <label><span>Company</span><input name="company" defaultValue={c.company} disabled={live} required /></label>
              <label><span>Symbol</span><input name="symbol" defaultValue={c.symbol} disabled={live} required /></label>
              <label><span>Direction</span>
                <select name="side" defaultValue={c.side} disabled={live}><option>BUY</option><option>SELL</option></select></label>
            </div>
            <label><span>Headline</span><input name="title" defaultValue={c.title} maxLength={140} required /></label>
            <div className="g3">
              <label><span>Entry (₹)</span><input className="num" name="entry" type="number" step="any" min="0" defaultValue={c.entry} required /></label>
              <label><span>Target (₹)</span><input className="num" name="target" type="number" step="any" min="0" defaultValue={c.target} required /></label>
              <label><span>Stop (₹)</span><input className="num" name="stop" type="number" step="any" min="0" defaultValue={c.stop} required /></label>
            </div>
            <label><span>Reasons</span><textarea name="thesis" rows={9} defaultValue={c.thesis} required /></label>
            <div className="g2">
              <label><span>Risks</span><textarea name="risks" rows={5} defaultValue={c.risks} required /></label>
              <label><span>What would prove it wrong</span><textarea name="wrong_if" rows={5} defaultValue={c.wrong_if} required /></label>
            </div>
            <label style={{ maxWidth: 220 }}><span>Valid until</span><input name="valid_until" type="date" defaultValue={c.valid_until} required /></label>
            {live && <label><span>Reason for the change (clients will see this)</span><input name="reason" maxLength={500} required /></label>}
            <div className="row">
              {draft && <button className="ghost" name="act" value="draft">Save draft</button>}
              {draft && <button name="act" value="publish" data-confirm="Publish this call and email your clients?">Approve and publish</button>}
              {live && <button name="act" value="live" data-confirm="Save this change to the public record and email your clients?">Save change</button>}
            </div>
          </Form>
        </div>
      )}
      {live && (
        <div className="panel">
          <h2>Close this call early</h2>
          <Form action={endCall}>
            <input type="hidden" name="id" value={c.id} />
            <label><span>Reason (clients will see this)</span><input name="reason" maxLength={500} required /></label>
            <button className="danger" data-confirm="Close this call? It cannot be reopened.">Close call</button>
          </Form>
        </div>
      )}
      {!draft && !live && <div className="panel"><h2>{c.title}</h2><p>{c.close_note}</p><p className="muted small">This record is final and cannot be edited.</p></div>}
      <div className="panel">
        <h2>History</h2>
        <ul className="log">
          {log.map((h) => (
            <li key={h.id}><span className="small muted">{when(h.at)}</span><div><strong>{h.actor}</strong>: {h.what}{!h.is_public && <span className="small muted"> (private)</span>}</div></li>
          ))}
        </ul>
      </div>
      <div className="row between">
        <Link href="/app">Back to calls</Link>
        {draft && <form action={removeDraft}><input type="hidden" name="id" value={c.id} /><button className="danger">Delete draft</button></form>}
      </div>
    </>
  );
}
