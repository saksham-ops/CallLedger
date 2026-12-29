import { Copy } from '@/components/Form';
import { requireAnalyst } from '@/lib/auth';
import { baseUrl } from '@/lib/url';
import { newKey } from '../../actions';

export default async function Connect() {
  const a = await requireAnalyst();
  const link = `${await baseUrl()}/mcp/${a.mcp_key}`;
  return (
    <>
      <h1>Connect Claude</h1>
      <div className="panel">
        <h2>Your private MCP link</h2>
        <p className="code">{link}</p>
        <div className="row"><Copy text={link} />{!a.is_demo && <form action={newKey}><button className="danger">Replace link</button></form>}</div>
        <p className="small muted" style={{ marginTop: 12 }}>Anyone with this link can read your calls and create drafts. They cannot publish. {a.is_demo ? 'The link is fixed on this shared demo account.' : 'Replacing it stops the old link at once.'}</p>
      </div>
      <div className="panel">
        <h2>Steps</h2>
        <ol>
          <li>In Claude, open Customize, then Connectors.</li>
          <li>Click the add button and choose a custom connector. If it asks for a type, pick Web.</li>
          <li>Name it CallLedger, paste the link above and add it. Leave the login fields empty.</li>
          <li>Start a new chat, make sure CallLedger is switched on, and send the message below.</li>
        </ol>
        <p className="code">Draft a BUY call on HDFC Bank in CallLedger. Check the price first, then ask me for my entry, target, stop and reasons.</p>
      </div>
    </>
  );
}
