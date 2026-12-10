import { supabaseEnabled } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { HistoryTable, type SavedAnalysis } from '@/components/HistoryTable';

export const dynamic = 'force-dynamic';

export default async function HistoricoPage() {
  let rows: SavedAnalysis[] = [];
  let error = '';
  if (supabaseEnabled) {
    const supabase = await createClient();
    const res = await supabase
      .from('analises')
      .select('id, cliente, data_referencia, criado_em, fontes, parametros, resumo')
      .order('criado_em', { ascending: false })
      .limit(200);
    if (res.error) error = res.error.message;
    rows = (res.data ?? []) as SavedAnalysis[];
  }

  return (
    <>
      <section className="hero">
        <div className="container">
          <p className="eyebrow">History</p>
          <h1>Saved analyses</h1>
          <p>Summary of each analysis: coverage, totals and counts per category. The machine list itself is never stored.</p>
        </div>
      </section>
      <section className="section">
        <div className="container">
          {!supabaseEnabled ? (
            <div className="notice">
              History is available once Supabase is configured. Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
              <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> in <code>.env.local</code> (or in your Vercel environment variables).
            </div>
          ) : error ? (
            <div className="msg">Could not load the history: {error}</div>
          ) : (
            <HistoryTable rows={rows} />
          )}
        </div>
      </section>
    </>
  );
}
