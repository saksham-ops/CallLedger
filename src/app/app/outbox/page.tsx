import { requireAnalyst } from '@/lib/auth';
import { q } from '@/lib/db';
import { mailReady } from '@/lib/mail';
import { when } from '@/lib/format';

const LABEL: Record<string, string> = { queued: 'Waiting', sending: 'Sending', sent: 'Sent', failed: 'Failed' };

export default async function Outbox() {
  const a = await requireAnalyst();
  const list = await q('select * from outbox where analyst_id = $1 order by id desc limit 100', [a.id]);
  return (
    <>
      <h1>Emails</h1>
      <p className="muted">Every email the app has written for your clients.</p>
      {!mailReady() && <div className="msg">Email sending is not set up yet. Messages wait here until SMTP_USER and SMTP_PASS are added.</div>}
      {!list.length && <div className="panel">No emails yet. Add a client, then publish a call.</div>}
      {list.map((m) => (
        <details className="panel" key={m.id}>
          <summary><strong>{m.subject}</strong> <span className="muted">to {m.to_email}, {when(m.created_at)}. {LABEL[m.status]}</span></summary>
          <pre>{m.body}</pre>
          {m.error && <p className="msg">{m.error}</p>}
        </details>
      ))}
    </>
  );
}
