'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ISSUE_CATEGORIES, type Category } from '@/lib/engine/analyze';
import { SOURCE_BY_KEY, type SourceKey } from '@/lib/engine/sources';
import { CATEGORY_TONE, categoryDisplay, nf } from '@/lib/labels';
import { createClient } from '@/lib/supabase/client';

export interface SavedAnalysis {
  id: string;
  cliente: string;
  data_referencia: string;
  criado_em: string;
  fontes: Record<string, { arquivo?: string; linhas: number }>;
  parametros: { scan_antigo_dias: number; tanium_ativo_dias: number };
  resumo: {
    coveragePct: number;
    activeMachines: number;
    activeCovered: number;
    ilmtHostnames: number;
    maquinas_com_inconsistencia: number;
    byIssue: Record<Category, number>;
  };
}

export function HistoryTable({ rows }: { rows: SavedAnalysis[] }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async (id: string) => {
    setBusy(true);
    await createClient().from('analises').delete().eq('id', id);
    setBusy(false);
    setConfirming(null);
    router.refresh();
  };

  if (!rows.length) return <div className="empty">Nenhuma análise salva ainda. Execute uma análise e clique em “Salvar no histórico”.</div>;

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Cliente</th>
            <th>Referência</th>
            <th>Fontes</th>
            <th>Cobertura</th>
            <th>Ativas</th>
            <th>Com inconsistência</th>
            <th>Detalhe</th>
            <th>Salvo em</th>
            <th><span className="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><strong>{r.cliente}</strong></td>
              <td>{r.data_referencia.split('-').reverse().join('/')}</td>
              <td>{Object.keys(r.fontes).map((k) => SOURCE_BY_KEY[k as SourceKey]?.label ?? k).join(', ')}</td>
              <td className="num"><strong>{r.resumo.coveragePct.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}%</strong></td>
              <td className="num">{nf.format(r.resumo.activeMachines)}</td>
              <td className="num">{nf.format(r.resumo.maquinas_com_inconsistencia)}</td>
              <td>
                {ISSUE_CATEGORIES.filter((c) => r.resumo.byIssue?.[c]).map((c) => (
                  <div key={c}>
                    <span className={`badge tone-${CATEGORY_TONE[c]}`}>
                      {categoryDisplay(c, r.parametros.scan_antigo_dias)}: {nf.format(r.resumo.byIssue[c])}
                    </span>
                  </div>
                ))}
              </td>
              <td className="muted">{new Date(r.criado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td>
              <td>
                {confirming === r.id ? (
                  <div className="btn-row" style={{ flexWrap: 'nowrap' }}>
                    <button type="button" className="btn btn-sm" disabled={busy} onClick={() => remove(r.id)}>Confirmar</button>
                    <button type="button" className="btn btn-sm" onClick={() => setConfirming(null)}>Cancelar</button>
                  </div>
                ) : (
                  <button type="button" className="btn btn-sm" onClick={() => setConfirming(r.id)}>Excluir</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
