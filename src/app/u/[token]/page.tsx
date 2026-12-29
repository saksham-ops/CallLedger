import { notFound } from 'next/navigation';
import { q } from '@/lib/db';
import { unsubscribe } from '../../actions';

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [c] = await q('select active from clients where token = $1', [token]);
  if (!c) notFound();
  return (
    <main className="wrap" style={{ maxWidth: 480, paddingTop: 80 }}><div className="panel">
      {c.active
        ? <><h1>Stop these emails?</h1><p>You will no longer get updates about this analyst&apos;s calls.</p>
          <form action={unsubscribe}><input type="hidden" name="token" value={token} /><button>Stop emails</button></form></>
        : <><h1>You are unsubscribed</h1><p>You will not get any more emails about these calls.</p></>}
    </div></main>
  );
}
