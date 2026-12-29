import { randomBytes } from 'crypto';
import { z } from 'zod';
import { q } from './db';
import type { Analyst } from './auth';
import { cleanSymbol, getPrices, istDay } from './prices';
import { findHit, levelError, priceHit } from './rules';
import { flushOutbox, queueMail } from './mail';

export type Call = {
  id: number; analyst_id: number; share_id: string; symbol: string; company: string; side: 'BUY' | 'SELL';
  title: string; thesis: string; risks: string; wrong_if: string; entry: number; target: number; stop: number;
  valid_until: string; status: string; last_price: number | null; last_checked: Date | null; levels_set_at: Date | null;
  published_at: Date | null; closed_at: Date | null; close_price: number | null; close_note: string | null;
  created_at: Date; updated_at: Date;
};

export const COLS = `id, analyst_id, share_id, symbol, company, side, title, thesis, risks, wrong_if, entry, target, stop,
  to_char(valid_until, 'YYYY-MM-DD') as valid_until, status, last_price, last_checked, levels_set_at, published_at,
  closed_at, close_price, close_note, created_at, updated_at`;

export const STATUS: Record<string, string> = {
  draft: 'Draft', live: 'Live', target_hit: 'Target hit', stop_hit: 'Stop hit', expired: 'Expired', closed: 'Closed by analyst',
};

const text = (max: number) => z.string().trim().min(1).max(max);
export const fields = {
  symbol: text(24).describe('NSE or BSE symbol, for example HDFCBANK.NS or 500180.BO. ".NS" is added if you leave it out.'),
  company: text(120).describe('Company name, for example HDFC Bank'),
  side: z.enum(['BUY', 'SELL']).describe('Direction of the call'),
  title: text(140).describe('One plain line that sums up the view'),
  thesis: text(6000).describe('The reasons for the view. Plain text, blank line between paragraphs. State only facts the analyst gave or that you checked.'),
  risks: text(3000).describe('The main risks. Plain text, one per line.'),
  wrong_if: text(1500).describe('What would prove this view wrong, in terms someone can check'),
  entry: z.number().positive().describe('Entry price in rupees'),
  target: z.number().positive().describe('Target price in rupees'),
  stop: z.number().positive().describe('Stop price in rupees'),
  valid_until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Last date the call is valid, as YYYY-MM-DD'),
};
export const callSchema = z.object(fields);
export type CallInput = z.infer<typeof callSchema>;
const KEYS = Object.keys(fields) as (keyof CallInput)[];
const LABEL: Record<string, string> = {
  symbol: 'Symbol', company: 'Company', side: 'Direction', title: 'Headline', thesis: 'Reasons', risks: 'Risks',
  wrong_if: 'What would prove it wrong', entry: 'Entry', target: 'Target', stop: 'Stop', valid_until: 'Valid until',
};

function check(raw: unknown): CallInput {
  const p = callSchema.safeParse(raw);
  if (!p.success) {
    const i = p.error.issues[0];
    throw new Error(`${LABEL[String(i.path[0])] || 'Form'}: ${i.message}`);
  }
  const d = { ...p.data, symbol: cleanSymbol(p.data.symbol) };
  const e = levelError(d);
  if (e) throw new Error(e);
  if (Number.isNaN(Date.parse(d.valid_until)) || new Date(d.valid_until).toISOString().slice(0, 10) !== d.valid_until) {
    throw new Error('Valid until is not a real date.');
  }
  if (d.valid_until <= istDay()) throw new Error('Valid until must be a future date.');
  return d;
}

function diff(a: Call, b: CallInput) {
  const out: string[] = [];
  for (const k of KEYS) {
    if (a[k] === b[k]) continue;
    const short = ['thesis', 'risks', 'wrong_if'].includes(k);
    out.push(short ? `${LABEL[k]} text changed` : `${LABEL[k]}: ${a[k]} to ${b[k]}`);
  }
  return out;
}

async function log(callId: number, actor: string, what: string, isPublic = false) {
  await q('insert into history (call_id, actor, what, is_public) values ($1,$2,$3,$4)', [callId, actor, what, isPublic]);
}

export async function getCall(analystId: number, id: number): Promise<Call> {
  const [c] = Number.isInteger(id) ? await q<Call>(`select ${COLS} from calls where id = $1 and analyst_id = $2`, [id, analystId]) : [];
  if (!c) throw new Error(`Call ${id} was not found.`);
  return c;
}

export async function listCalls(analystId: number) {
  return q<Call>(`select ${COLS} from calls where analyst_id = $1 order by updated_at desc limit 200`, [analystId]);
}

export async function createDraft(analystId: number, raw: unknown, actor: string) {
  const d = check(raw);
  const [r] = await q<{ id: number }>(
    `insert into calls (analyst_id, share_id, ${KEYS.join(', ')})
     values ($1, $2, ${KEYS.map((_, i) => '$' + (i + 3)).join(', ')}) returning id`,
    [analystId, randomBytes(9).toString('base64url'), ...KEYS.map((k) => d[k])],
  );
  await log(r.id, actor, 'Draft created');
  return getCall(analystId, r.id);
}

export async function updateDraft(analystId: number, id: number, patch: Partial<CallInput>, actor: string) {
  const old = await getCall(analystId, id);
  if (old.status !== 'draft') throw new Error('This call is already published. Only the analyst can change it, inside the app, with a reason.');
  const d = check({ ...pick(old), ...patch });
  const ch = diff(old, d);
  if (!ch.length) return old;
  await write(id, d, 'draft');
  await log(id, actor, ch.join('; '));
  return getCall(analystId, id);
}

function pick(c: Call): CallInput {
  return Object.fromEntries(KEYS.map((k) => [k, c[k]])) as CallInput;
}

async function write(id: number, d: CallInput, status: string, extra = '') {
  const r = await q(
    `update calls set ${KEYS.map((k, i) => `${k} = $${i + 3}`).join(', ')}, updated_at = now() ${extra}
     where id = $1 and status = $2 returning id`,
    [id, status, ...KEYS.map((k) => d[k])],
  );
  if (!r.length) throw new Error('This call changed while you were editing. Reload the page and try again.');
}

async function currentPrice(symbol: string) {
  try {
    return (await getPrices(symbol, 0)).price;
  } catch {
    return null;
  }
}

function pastLevel(d: CallInput, p: number | null) {
  if (p == null) return;
  const h = priceHit(d, p, p);
  if (h) throw new Error(`The price is ${p}, which is already past your ${h === 'stop_hit' ? 'stop' : 'target'}. Change the levels first.`);
}

export async function publish(a: Analyst, id: number, raw: unknown, base: string) {
  const old = await getCall(a.id, id);
  if (old.status !== 'draft') throw new Error('This call is already published.');
  const d = check(raw);
  const p = await currentPrice(d.symbol);
  pastLevel(d, p);
  const ch = diff(old, d);
  await write(id, d, 'draft', `, status = 'live', published_at = now(), levels_set_at = now()
    ${p == null ? '' : `, last_price = ${Number(p)}, last_checked = now()`}`);
  if (ch.length) await log(id, 'Analyst', ch.join('; '));
  await log(id, 'Analyst', `Approved and published. Entry ${d.entry}, target ${d.target}, stop ${d.stop}`, true);
  await tellClients(a, old.share_id, `New call: ${d.side} ${d.company}`,
    `${d.title}\n\nEntry ${d.entry}, target ${d.target}, stop ${d.stop}. Valid until ${d.valid_until}.`, base);
}

export async function editLive(a: Analyst, id: number, raw: any, reason: string, base: string) {
  const old = await getCall(a.id, id);
  if (old.status !== 'live') throw new Error('Only a live call can be changed here.');
  if (!reason.trim()) throw new Error('Give a reason. Clients will see it in the record.');
  const d = check({ ...raw, symbol: old.symbol, company: old.company, side: old.side });
  const ch = diff(old, d);
  if (!ch.length) throw new Error('Nothing was changed.');
  const levels = d.entry !== old.entry || d.target !== old.target || d.stop !== old.stop;
  if (levels) pastLevel(d, await currentPrice(d.symbol));
  await write(id, d, 'live', levels ? ', levels_set_at = now()' : '');
  const what = `${ch.join('; ')}. Reason: ${reason.trim().slice(0, 500)}`;
  await log(id, 'Analyst', what, true);
  await tellClients(a, old.share_id, `Changed: ${d.side} ${d.company}`, what, base);
}

export async function closeCall(a: Analyst, id: number, reason: string, base: string) {
  const c = await getCall(a.id, id);
  if (!reason.trim()) throw new Error('Give a reason. Clients will see it in the record.');
  const p = await currentPrice(c.symbol);
  await finish(a, c, 'closed', p ?? c.last_price, `Closed by the analyst. Reason: ${reason.trim().slice(0, 500)}`, base);
}

export async function deleteDraft(analystId: number, id: number) {
  await q(`delete from calls where id = $1 and analyst_id = $2 and status = 'draft'`, [id, analystId]);
}

async function finish(a: Analyst, c: Call, status: string, price: number | null, note: string, base: string) {
  const r = await q(
    `update calls set status = $2, close_price = $3, close_note = $4, closed_at = now(), updated_at = now()
     where id = $1 and status = 'live' and date_trunc('milliseconds', levels_set_at) = date_trunc('milliseconds', $5::timestamptz) returning id`,
    [c.id, status, price, note, c.levels_set_at],
  );
  if (!r.length) return false;
  await log(c.id, status === 'closed' ? 'Analyst' : 'Price check', note, true);
  await tellClients(a, c.share_id, `${STATUS[status]}: ${c.side} ${c.company}`, note, base);
  return true;
}

async function tellClients(a: Analyst, share: string, subject: string, body: string, base: string) {
  const list = await q('select name, email, token from clients where analyst_id = $1 and active', [a.id]);
  for (const c of list) {
    await queueMail(a.id, c.email, subject,
      `Hi ${c.name},\n\n${body}\n\nFull call and record: ${base}/c/${share}\n\n${a.name}\n${a.sebi_reg}\n${a.disclosure}\n\nStop these emails: ${base}/u/${c.token}`);
  }
  await flushOutbox();
}

export async function checkCalls(base: string, analystId?: number) {
  const calls = await q<Call>(`select ${COLS} from calls where status = 'live' ${analystId ? 'and analyst_id = $1' : ''} order by id`,
    analystId ? [analystId] : []);
  const out = { checked: 0, closed: 0, failed: [] as string[] };
  for (const c of calls) {
    const [a] = await q<Analyst>('select * from analysts where id = $1', [c.analyst_id]);
    const today = istDay();
    try {
      const p = await getPrices(c.symbol, 0);
      await q('update calls set last_price = $2, last_checked = now() where id = $1', [c.id, p.price]);
      out.checked++;
      const bars = p.bars.filter((b) => b.day <= c.valid_until);
      const h = findHit(c, bars, today <= c.valid_until ? p.price : c.entry, istDay(c.levels_set_at!), today);
      if (h) {
        const what = h.kind === 'target_hit' ? `reached the target of ${c.target}` : `reached the stop of ${c.stop}`;
        if (await finish(a, c, h.kind, h.price, `${c.company} ${what} on ${h.day}.`, base)) out.closed++;
      } else if (today > c.valid_until) {
        if (await finish(a, c, 'expired', p.price, `Reached the end date ${c.valid_until} without touching the target or stop.`, base)) out.closed++;
      }
    } catch (e) {
      out.failed.push(`${c.symbol}: ${e instanceof Error ? e.message : e}`);
    }
  }
  await flushOutbox();
  return out;
}
