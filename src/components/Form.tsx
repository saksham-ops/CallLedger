'use client';
import { startTransition, useActionState, useEffect, useState } from 'react';

export type State = { error?: string; ok?: string } | null;
type A = (s: State, f: FormData) => Promise<State>;

// Keeps what the person typed when the server sends back an error.
export function Form({ action, children, className }: { action: A; children: React.ReactNode; className?: string }) {
  const [state, run, busy] = useActionState(action, null);
  return (
    <form className={className} onSubmit={(e) => {
      e.preventDefault();
      const el = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      if (el?.dataset.confirm && !window.confirm(el.dataset.confirm)) return;
      const f = new FormData(e.currentTarget, el);
      startTransition(() => run(f));
    }}>
      <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>{children}</fieldset>
      {state?.error && <div className="msg" role="alert" style={{ marginTop: 14 }}>{state.error}</div>}
      {state?.ok && <div className="msg ok" role="status" style={{ marginTop: 14 }}>{state.ok}</div>}
    </form>
  );
}

export function Copy({ text }: { text: string }) {
  const [done, set] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => set(false), 2000);
    return () => clearTimeout(t);
  }, [done]);
  return <button type="button" className="ghost" onClick={() => navigator.clipboard.writeText(text).then(() => set(true))}>{done ? 'Copied' : 'Copy'}</button>;
}
