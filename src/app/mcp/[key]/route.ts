import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { q } from '@/lib/db';
import { Call, createDraft, fields, getCall, listCalls, updateDraft } from '@/lib/calls';
import { cleanSymbol, getPrices } from '@/lib/prices';
import { baseUrl } from '@/lib/url';

export const maxDuration = 60;

const ok = (o: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(o, null, 2) }] });

function wrap<A>(f: (a: A) => Promise<unknown>) {
  return async (a: A) => {
    try {
      return ok(await f(a));
    } catch (e) {
      return { isError: true, ...ok({ error: e instanceof Error ? e.message : 'Something went wrong' }) };
    }
  };
}

function build(analystId: number, base: string) {
  const s = new McpServer({ name: 'CallLedger', version: '1.0.0' }, {
    instructions:
      'CallLedger publishes and tracks stock calls for research analysts. You write drafts. The analyst reviews, edits and publishes them in the app, so never say a call is live after you create it. ' +
      'Use the levels the analyst gives you. If any level is missing, ask for it and do not pick one yourself. After saving, give the analyst the edit_link.',
  });
  const view = (c: Call) => ({ ...c, analyst_id: undefined, share_id: undefined, edit_link: `${base}/app/calls/${c.id}` });

  s.registerTool('get_price', {
    title: 'Get stock price',
    description: 'Latest price and 1 year high and low for an NSE or BSE stock. Prices may be delayed.',
    inputSchema: { symbol: fields.symbol },
    annotations: { readOnlyHint: true, openWorldHint: true },
  }, wrap(async (a: { symbol: string }) => {
    const y = cleanSymbol(a.symbol);
    const p = await getPrices(y);
    return {
      symbol: y, name: p.name, price: p.price, currency: p.currency,
      year_high: p.bars.length ? Math.max(...p.bars.map((b) => b.high)) : null,
      year_low: p.bars.length ? Math.min(...p.bars.map((b) => b.low)) : null,
    };
  }));

  s.registerTool('create_draft', {
    title: 'Create draft call',
    description: 'Save a new stock call as a draft in CallLedger. Clients cannot see it until the analyst publishes it in the app.',
    inputSchema: fields,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, wrap(async (a) => ({ saved: 'draft, not published', ...view(await createDraft(analystId, a, 'Claude')) })));

  s.registerTool('update_draft', {
    title: 'Update draft call',
    description: 'Change fields on a draft. Send only the fields that change. Published calls cannot be changed from here.',
    inputSchema: { id: z.number().int(), ...z.object(fields).partial().shape },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, wrap(async ({ id, ...rest }) => {
    const patch = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
    return view(await updateDraft(analystId, id, patch, 'Claude'));
  }));

  s.registerTool('list_calls', {
    title: 'List calls',
    description: 'List the analyst\'s calls with status, levels and last checked price.',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, wrap(async () => (await listCalls(analystId)).map((c) => ({
    id: c.id, symbol: c.symbol, side: c.side, title: c.title, status: c.status, entry: c.entry, target: c.target,
    stop: c.stop, last_price: c.last_price, valid_until: c.valid_until, edit_link: `${base}/app/calls/${c.id}`,
  }))));

  s.registerTool('get_call', {
    title: 'Get one call',
    description: 'Read one call in full, with its change history.',
    inputSchema: { id: z.number().int() },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, wrap(async (a: { id: number }) => ({
    ...view(await getCall(analystId, a.id)),
    history: await q('select at, actor, what from history where call_id = $1 order by id', [a.id]),
  })));
  return s;
}

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const [a] = await q<{ id: number }>('select id from analysts where mcp_key = $1', [key]);
  if (!a) return new Response('Not found', { status: 404 });
  const t = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await build(a.id, await baseUrl()).connect(t);
  return t.handleRequest(req);
}

const no = () => new Response('Use POST', { status: 405, headers: { Allow: 'POST' } });
export { no as GET, no as DELETE };
