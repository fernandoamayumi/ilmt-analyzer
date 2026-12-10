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
          <p className="eyebrow">Histórico</p>
          <h1>Análises salvas</h1>
          <p>Resumo de cada análise: cobertura, totais e contagem por categoria. A lista de máquinas não fica salva.</p>
        </div>
      </section>
      <section className="section">
        <div className="container">
          {!supabaseEnabled ? (
            <div className="notice">
              O histórico fica disponível depois de configurar o Supabase. Preencha <code>NEXT_PUBLIC_SUPABASE_URL</code> e{' '}
              <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> no arquivo <code>.env.local</code> (ou nas variáveis da Vercel).
            </div>
          ) : error ? (
            <div className="msg">Não foi possível carregar o histórico: {error}</div>
          ) : (
            <HistoryTable rows={rows} />
          )}
        </div>
      </section>
    </>
  );
}
