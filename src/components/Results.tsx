'use client';
import { useState } from 'react';
import { ISSUE_CATEGORIES, type AnalysisResult, type Category } from '@/lib/engine/analyze';
import { resultToCsv, resultToXlsx, summaryToCsv } from '@/lib/engine/export';
import { SOURCE_BY_KEY } from '@/lib/engine/sources';
import { CATEGORY_HELP, CATEGORY_TONE, categoryDisplay, nf } from '@/lib/labels';
import { createClient } from '@/lib/supabase/client';
import { ResultsTable } from './ResultsTable';

interface Props {
  result: AnalysisResult;
  cliente: string;
  historyEnabled: boolean;
  files: Record<string, string>;
}

function download(data: Blob | string, name: string, type = 'text/csv;charset=utf-8') {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Results({ result, cliente, historyEnabled, files }: Props) {
  const [filter, setFilter] = useState<Category | null>(null);
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveMsg, setSaveMsg] = useState('');
  const s = result.summary;
  const d = result.config.staleDays;
  const issues = result.rows.filter((r) => r.inconsistencias.length > 0).length;
  const maxIssue = Math.max(1, ...ISSUE_CATEGORIES.map((c) => s.byIssue[c]));
  const slug = `${(cliente || 'cliente').replace(/[^\w-]+/g, '_')}_${result.config.referenceDate.slice(0, 10)}`;

  const save = async () => {
    setSaving('saving');
    const { error } = await createClient().from('analises').insert({
      cliente: cliente || 'Sem nome',
      data_referencia: result.config.referenceDate.slice(0, 10),
      fontes: Object.fromEntries(result.sources.filter((x) => x.loaded).map((x) => [x.key, { arquivo: files[x.key], linhas: x.rows, ignoradas: x.ignored, ativas: x.active, ativas_no_ilmt: x.activeInIlmt }])),
      parametros: { scan_antigo_dias: result.config.staleDays, tanium_ativo_dias: result.config.taniumActiveDays },
      resumo: { ...s, maquinas_com_inconsistencia: issues, total_hostnames: result.rows.length },
    });
    setSaving(error ? 'error' : 'saved');
    setSaveMsg(error ? `Não foi possível salvar: ${error.message}` : 'Resumo salvo no histórico.');
  };

  return (
    <section className="section" id="resultado">
      <div className="container">
        <div className="section-head">
          <h2>Resultado{cliente ? ` · ${cliente}` : ''}</h2>
          <div className="btn-row">
            <button type="button" className="btn btn-sm" onClick={() => download(resultToCsv(result), `resultado_analise_${slug}.csv`)}>Exportar CSV</button>
            <button type="button" className="btn btn-sm" onClick={() => download(summaryToCsv(result), `resumo_analise_${slug}.csv`)}>Exportar resumo</button>
            <button type="button" className="btn btn-sm" onClick={async () => download(await resultToXlsx(result, cliente), `analise_ilmt_${slug}.xlsx`)}>Exportar Excel</button>
            {historyEnabled && (
              <button type="button" className="btn btn-sm btn-primary" disabled={saving === 'saving' || saving === 'saved'} onClick={save}>
                {saving === 'saving' ? 'Salvando…' : saving === 'saved' ? 'Salvo' : 'Salvar no histórico'}
              </button>
            )}
          </div>
        </div>
        {saveMsg && <div className={`msg ${saving === 'saved' ? 'ok' : ''}`} style={{ marginBottom: 16 }}>{saveMsg}</div>}

        <div className="kpis">
          <div className="kpi hero-kpi">
            <div className="label">Cobertura do ILMT</div>
            <div className="value">{s.coveragePct.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}%</div>
            <div className="sub">{nf.format(s.activeCovered)} de {nf.format(s.activeMachines)} máquinas ativas estão no ILMT</div>
          </div>
          <div className="kpi">
            <div className="label">Máquinas ativas no ambiente</div>
            <div className="value">{nf.format(s.activeMachines)}</div>
            <div className="sub">Ativas em pelo menos uma fonte, sem conflito</div>
          </div>
          <div className="kpi">
            <div className="label">Hostnames no ILMT</div>
            <div className="value">{nf.format(s.ilmtHostnames)}</div>
            <div className="sub">{nf.format(s.ilmtRecords)} registros no audit snapshot</div>
          </div>
          <div className="kpi">
            <div className="label">Máquinas com inconsistência</div>
            <div className="value">{nf.format(issues)}</div>
            <div className="sub">de {nf.format(result.rows.length)} hostnames analisados</div>
          </div>
        </div>

        <div className="charts">
          <div className="card">
            <h3>Inconsistências encontradas</h3>
            <p className="card-sub">Uma máquina pode ter mais de uma. Clique numa barra para filtrar a tabela.</p>
            <div className="bars">
              {ISSUE_CATEGORIES.map((c) => {
                const v = s.byIssue[c];
                const pct = result.rows.length ? ((100 * v) / result.rows.length).toFixed(1) : '0';
                return (
                  <button
                    key={c}
                    type="button"
                    className="bar-row"
                    aria-pressed={filter === c}
                    onClick={() => setFilter(filter === c ? null : c)}
                  >
                    <span className="bar-label">
                      <span className={`badge tone-${CATEGORY_TONE[c]}`}>{categoryDisplay(c, d)}</span>
                    </span>
                    <span className="bar-track">
                      <span className="bar-fill" style={{ display: 'block', width: `${(100 * v) / maxIssue}%` }} />
                    </span>
                    <span className="bar-value">{nf.format(v)}</span>
                    <span className="tip" role="tooltip">
                      {nf.format(v)} máquinas · {pct.replace('.', ',')}% dos hostnames · {CATEGORY_HELP[c]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="card">
            <h3>Cobertura por fonte</h3>
            <p className="card-sub">Máquinas ativas em cada fonte que também estão no ILMT.</p>
            {result.sources.filter((x) => x.key !== 'ilmt').map((x) => {
              const label = SOURCE_BY_KEY[x.key].label;
              if (!x.loaded) {
                return (
                  <div key={x.key} className="meter-row">
                    <div className="meter-top"><span>{label}</span><span className="muted">Não enviado</span></div>
                  </div>
                );
              }
              const pct = x.active ? (100 * x.activeInIlmt) / x.active : 0;
              return (
                <div key={x.key} className="meter-row">
                  <div className="meter-top">
                    <span>{label}</span>
                    <strong>{pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</strong>
                  </div>
                  <div className="meter" role="img" aria-label={`${label}: ${x.activeInIlmt} de ${x.active} no ILMT`}>
                    <div style={{ width: `${pct}%` }} />
                  </div>
                  <div className="meter-note">
                    {nf.format(x.activeInIlmt)} de {nf.format(x.active)} ativas no ILMT · {nf.format(x.rows)} linhas no arquivo
                    {x.ignored ? ` · ${nf.format(x.ignored)} ignoradas` : ''}
                  </div>
                  <span className="tip" role="tooltip">{nf.format(x.active - x.activeInIlmt)} máquinas ativas no {label} sem registro no ILMT</span>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ marginTop: 32 }}>
          <ResultsTable rows={result.rows} staleDays={d} filter={filter} onFilter={setFilter} />
        </div>
      </div>
    </section>
  );
}
