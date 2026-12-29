import Link from 'next/link';
import { requireAnalyst } from '@/lib/auth';
import { logout } from '../actions';

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireAnalyst();
  return (
    <>
      <header className="bar"><nav className="in">
        <Link className="brand" href="/app">CallLedger</Link>
        <Link href="/app">Calls</Link><Link href="/app/clients">Clients</Link>
        <Link href="/app/outbox">Emails</Link><Link href="/app/connect">Connect Claude</Link>
        <form action={logout}><button>Log out</button></form>
      </nav></header>
      <main className="wrap">{children}</main>
    </>
  );
}
