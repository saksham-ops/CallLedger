import { Form } from '@/components/Form';
import { login } from '../actions';

export default function Login() {
  return (
    <main className="wrap" style={{ maxWidth: 420, paddingTop: 80 }}>
      <div className="panel">
        <h1>Log in</h1>
        <Form action={login}>
          <label><span>Username</span><input name="username" autoComplete="username" required /></label>
          <label><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
          <button>Log in</button>
        </Form>
      </div>
    </main>
  );
}
