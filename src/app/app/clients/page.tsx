import { Form } from '@/components/Form';
import { requireAnalyst } from '@/lib/auth';
import { q } from '@/lib/db';
import { addClient, removeClient } from '../../actions';

export default async function Clients() {
  const a = await requireAnalyst();
  const list = await q('select id, name, email, active from clients where analyst_id = $1 order by id', [a.id]);
  return (
    <>
      <h1>Clients</h1>
      <p className="muted">They get an email when you publish, change or close a call, and when a price level is reached. Only add people who agreed to this.</p>
      <div className="panel">
        <Form action={addClient}>
          <div className="g2">
            <label><span>Name</span><input name="name" maxLength={80} required /></label>
            <label><span>Email</span><input name="email" type="email" required /></label>
          </div>
          <button>Add client</button>
        </Form>
      </div>
      {list.length > 0 && <div className="panel"><ul className="log">
        {list.map((c) => (
          <li key={c.id} style={{ gridTemplateColumns: 'minmax(0,1fr) auto', alignItems: 'center' }}>
            <div><strong>{c.name}</strong> <span className="muted">{c.email}</span></div>
            {c.active
              ? <form action={removeClient}><input type="hidden" name="id" value={c.id} /><button className="ghost">Remove</button></form>
              : <span className="small muted">Unsubscribed</span>}
          </li>
        ))}
      </ul></div>}
    </>
  );
}
