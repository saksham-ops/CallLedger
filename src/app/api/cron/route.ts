import { checkCalls } from '@/lib/calls';
import { baseUrl } from '@/lib/url';

export const maxDuration = 60;

export async function GET(req: Request) {
  const s = process.env.CRON_SECRET;
  if (!s || req.headers.get('authorization') !== `Bearer ${s}`) return new Response('Not allowed', { status: 401 });
  return Response.json(await checkCalls(await baseUrl()));
}
