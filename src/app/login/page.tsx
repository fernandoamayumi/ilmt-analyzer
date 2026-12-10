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
      setError('Este usuário não tem permissão para acessar o sistema.');
    }
  }, []);

  if (!supabaseEnabled) {
    return (
      <div className="container login">
        <div className="notice">O login está desativado porque o Supabase ainda não foi configurado.</div>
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
      setError('E-mail ou senha incorretos.');
      return;
    }
    // Recarrega a página inteira para o servidor validar se o e-mail tem permissão.
    window.location.href = '/';
  };

  return (
    <div className="container login">
      <form className="card" onSubmit={submit}>
        <p className="eyebrow">ILMT Analyzer</p>
        <h1 style={{ margin: '0 0 24px', fontSize: 28 }}>Entrar</h1>
        <div className="field" style={{ marginBottom: 16 }}>
          <label htmlFor="email">E-mail</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field" style={{ marginBottom: 24 }}>
          <label htmlFor="senha">Senha</label>
          <input id="senha" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <div className="msg" style={{ marginBottom: 16 }}>{error}</div>}
        <button type="submit" className="btn btn-primary" disabled={busy} style={{ width: '100%', justifyContent: 'center' }}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
