'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { supabaseEnabled } from '@/lib/supabase/config';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('erro') === 'acesso') {
      setError('This user is not allowed to access the app.');
    }
  }, []);

  if (!supabaseEnabled) {
    return (
      <div className="container login">
        <div className="notice">Sign-in is disabled because Supabase is not configured.</div>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      setError('Wrong email or password.');
      return;
    }
    // Full reload so the server can check whether this email is allowed.
    window.location.href = '/';
  };

  return (
    <div className="container login">
      <form className="card" onSubmit={submit}>
        <p className="eyebrow">ILMT Analyzer</p>
        <h1 style={{ margin: '0 0 24px', fontSize: 28 }}>Sign in</h1>
        <div className="field" style={{ marginBottom: 16 }}>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field" style={{ marginBottom: 24 }}>
          <label htmlFor="senha">Password</label>
          <input id="senha" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <div className="msg" style={{ marginBottom: 16 }}>{error}</div>}
        <button type="submit" className="btn btn-primary" disabled={busy} style={{ width: '100%', justifyContent: 'center' }}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
