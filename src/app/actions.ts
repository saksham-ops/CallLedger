'use server';
import { randomBytes } from 'crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { endSession, requireAnalyst, startSession } from '@/lib/auth';
import { q } from '@/lib/db';
import { checkPassword } from '@/lib/password';
import { checkCalls, closeCall, deleteDraft, editLive, publish, updateDraft } from '@/lib/calls';
import { baseUrl } from '@/lib/url';
import type { State } from '@/components/Form';

const MAX_CLIENTS = 20;
const msg = (e: unknown) => ({ error: e instanceof Error ? e.message : 'Something went wrong. Try again.' });
const str = (f: FormData, k: string) => String(f.get(k) || '');

export async function login(_: State, f: FormData): Promise<State> {
  const [a] = await q('select id, pass_hash from analysts where username = $1', [str(f, 'username').trim().toLowerCase()]);
  if (!a || !checkPassword(str(f, 'password'), a.pass_hash)) return { error: 'Wrong username or password.' };
  await startSession(a.id);
  redirect('/app');
}

export async function logout() {
  await endSession();
  redirect('/');
}

export async function saveCall(_: State, f: FormData): Promise<State> {
  const a = await requireAnalyst();
  const id = Number(f.get('id'));
  const act = str(f, 'act');
  const raw: any = {};
  for (const k of ['symbol', 'company', 'side', 'title', 'thesis', 'risks', 'wrong_if', 'valid_until']) {
    if (f.has(k)) raw[k] = str(f, k).replace(/\r\n/g, '\n').trim();
  }
  for (const k of ['entry', 'target', 'stop']) raw[k] = Number(f.get(k));
  try {
    const base = await baseUrl();
    if (act === 'publish') await publish(a, id, raw, base);
    else if (act === 'live') await editLive(a, id, raw, str(f, 'reason'), base);
    else await updateDraft(a.id, id, raw, 'Analyst');
  } catch (e) {
    return msg(e);
  }
  revalidatePath('/app', 'layout');
  return { ok: act === 'publish' ? 'Published. The client page is live.' : 'Saved.' };
}

export async function endCall(_: State, f: FormData): Promise<State> {
  const a = await requireAnalyst();
  try {
    await closeCall(a, Number(f.get('id')), str(f, 'reason'), await baseUrl());
  } catch (e) {
    return msg(e);
  }
  revalidatePath('/app', 'layout');
  return { ok: 'Call closed.' };
}

export async function removeDraft(f: FormData) {
  const a = await requireAnalyst();
  await deleteDraft(a.id, Number(f.get('id')));
  redirect('/app');
}

export async function runCheck(_: State): Promise<State> {
  const a = await requireAnalyst();
  const r = await checkCalls(await baseUrl(), a.id);
  revalidatePath('/app', 'layout');
  if (r.failed.length) return { error: `Checked ${r.checked}, failed ${r.failed.length}. ${r.failed[0]}` };
  return { ok: `Checked ${r.checked} live ${r.checked === 1 ? 'call' : 'calls'}. ${r.closed} reached a level or end date.` };
}

export async function addClient(_: State, f: FormData): Promise<State> {
  const a = await requireAnalyst();
  const name = str(f, 'name').trim().slice(0, 80);
  const email = str(f, 'email').trim().toLowerCase();
  if (!name || !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(email) || email.length > 200) return { error: 'Enter a name and a valid email.' };
  const [{ n }] = await q('select count(*)::int as n from clients where analyst_id = $1', [a.id]);
  if (n >= MAX_CLIENTS) return { error: `This version allows ${MAX_CLIENTS} clients.` };
  const r = await q(
    'insert into clients (analyst_id, name, email, token) values ($1,$2,$3,$4) on conflict do nothing returning id',
    [a.id, name, email, randomBytes(18).toString('base64url')],
  );
  if (!r.length) return { error: 'That email is already on your list.' };
  revalidatePath('/app/clients');
  return { ok: `${name} was added.` };
}

export async function removeClient(f: FormData) {
  const a = await requireAnalyst();
  await q('delete from clients where id = $1 and analyst_id = $2 and active', [Number(f.get('id')), a.id]);
  revalidatePath('/app/clients');
}

export async function newKey() {
  const a = await requireAnalyst();
  if (a.is_demo) return;
  await q('update analysts set mcp_key = $2 where id = $1', [a.id, randomBytes(24).toString('hex')]);
  revalidatePath('/app/connect');
}

export async function unsubscribe(f: FormData) {
  const t = str(f, 'token');
  await q('update clients set active = false where token = $1', [t]);
  redirect(`/u/${encodeURIComponent(t)}`);
}
