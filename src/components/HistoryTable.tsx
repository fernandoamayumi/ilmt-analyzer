'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ISSUE_CATEGORIES, type Category } from '@/lib/engine/analyze';
import { SOURCE_BY_KEY, type SourceKey } from '@/lib/engine/sources';
import { CATEGORY_TONE, categoryDisplay, nf, pct } from '@/lib/labels';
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

  if (!rows.length) return <div className="empty">No saved analyses yet. Run an analysis and click “Save to history”.</div>;

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Client</th>
            <th>Reference date</th>
            <th>Sources</th>
            <th>Coverage</th>
            <th>Active</th>
            <th>With issues</th>
            <th>Breakdown</th>
            <th>Saved on</th>
            <th><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><strong>{r.cliente}</strong></td>
              <td>{r.data_referencia}</td>
              <td>{Object.keys(r.fontes).map((k) => SOURCE_BY_KEY[k as SourceKey]?.label ?? k).join(', ')}</td>
              <td className="num"><strong>{pct(r.resumo.coveragePct)}%</strong></td>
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
              <td className="muted">{new Date(r.criado_em).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</td>
              <td>
                {confirming === r.id ? (
                  <div className="btn-row" style={{ flexWrap: 'nowrap' }}>
                    <button type="button" className="btn btn-sm" disabled={busy} onClick={() => remove(r.id)}>Confirm</button>
                    <button type="button" className="btn btn-sm" onClick={() => setConfirming(null)}>Cancel</button>
                  </div>
                ) : (
                  <button type="button" className="btn btn-sm" onClick={() => setConfirming(r.id)}>Delete</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
