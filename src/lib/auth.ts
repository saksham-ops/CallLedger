import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { q } from './db';

export type Analyst = {
  id: number; username: string; name: string; sebi_reg: string; disclosure: string;
  email: string; is_demo: boolean; mcp_key: string;
};

const DAYS = 7;

function sign(s: string) {
  if (!process.env.SESSION_SECRET) throw new Error('SESSION_SECRET is not set');
  return createHmac('sha256', process.env.SESSION_SECRET).update(s).digest('hex');
}

export async function startSession(id: number) {
  const body = `${id}.${Date.now() + DAYS * 86400000}`;
  (await cookies()).set('session', `${body}.${sign(body)}`, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIE,
    path: '/', maxAge: DAYS * 86400,
  });
}

export async function endSession() {
  (await cookies()).delete('session');
}

export async function requireAnalyst(): Promise<Analyst> {
  const raw = (await cookies()).get('session')?.value || '';
  const [id, exp, mac] = raw.split('.');
  const good = mac ? sign(`${id}.${exp}`) : '';
  if (!mac || mac.length !== good.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(good)) || Number(exp) < Date.now()) {
    redirect('/login');
  }
  const [a] = await q<Analyst>('select * from analysts where id = $1', [Number(id)]);
  if (!a) redirect('/login');
  return a;
}
