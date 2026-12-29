import Link from 'next/link';

export default function Home() {
  return (
    <>
      <header className="bar"><div className="in"><Link className="brand" href="/">CallLedger</Link><Link href="/login">Log in</Link></div></header>
      <section className="hero"><div className="wrap" style={{ padding: '0 20px' }}>
        <h1>Every stock call, tracked to the end.</h1>
        <p>For SEBI-registered research analysts. Write the call with your own Claude, approve it here, and your clients see how it plays out.</p>
        <Link className="btn" href="/login">Open the demo</Link>
      </div></section>
      <main className="wrap steps">
        <section><h2>Write it in Claude</h2><p>Give Claude your view and your levels. The write-up arrives here as a draft that only you can see.</p></section>
        <section><h2>Check it and publish</h2><p>Fix the wording, confirm entry, target and stop, then publish. Clients get an email and a live page.</p></section>
        <section><h2>We watch the price</h2><p>Prices are checked every trading day. When a level is reached, clients are told and the record closes with the date.</p></section>
      </main>
    </>
  );
}
