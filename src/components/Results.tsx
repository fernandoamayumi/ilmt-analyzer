'use client';
import { useState } from 'react';
import { ISSUE_CATEGORIES, type AnalysisResult, type Category } from '@/lib/engine/analyze';
import { resultToCsv, resultToXlsx, summaryToCsv } from '@/lib/engine/export';
import { SOURCE_BY_KEY } from '@/lib/engine/sources';
import { CATEGORY_HELP, CATEGORY_TONE, categoryDisplay, nf, pct as fmtPct } from '@/lib/labels';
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
  const slug = `${(cliente || 'client').replace(/[^\w-]+/g, '_')}_${result.config.referenceDate.slice(0, 10)}`;

  const save = async () => {
    setSaving('saving');
    const { error } = await createClient().from('analises').insert({
      cliente: cliente || 'Unnamed',
      data_referencia: result.config.referenceDate.slice(0, 10),
      fontes: Object.fromEntries(result.sources.filter((x) => x.loaded).map((x) => [x.key, { arquivo: files[x.key], linhas: x.rows, ignoradas: x.ignored, ativas: x.active, ativas_no_ilmt: x.activeInIlmt }])),
      parametros: { scan_antigo_dias: result.config.staleDays, tanium_ativo_dias: result.config.taniumActiveDays },
      resumo: { ...s, maquinas_com_inconsistencia: issues, total_hostnames: result.rows.length },
    });
    setSaving(error ? 'error' : 'saved');
    setSaveMsg(error ? `Could not save: ${error.message}` : 'Summary saved to history.');
  };

  return (
    <section className="section" id="resultado">
      <div className="container">
        <div className="section-head">
          <h2>Results{cliente ? ` · ${cliente}` : ''}</h2>
          <div className="btn-row">
            <button type="button" className="btn btn-sm" onClick={() => download(resultToCsv(result), `ilmt_results_${slug}.csv`)}>Export CSV</button>
            <button type="button" className="btn btn-sm" onClick={() => download(summaryToCsv(result), `ilmt_summary_${slug}.csv`)}>Export summary</button>
            <button type="button" className="btn btn-sm" onClick={async () => download(await resultToXlsx(result, cliente), `ilmt_analysis_${slug}.xlsx`)}>Export Excel</button>
            {historyEnabled && (
              <button type="button" className="btn btn-sm btn-primary" disabled={saving === 'saving' || saving === 'saved'} onClick={save}>
                {saving === 'saving' ? 'Saving…' : saving === 'saved' ? 'Saved' : 'Save to history'}
              </button>
            )}
          </div>
        </div>
        {saveMsg && <div className={`msg ${saving === 'saved' ? 'ok' : ''}`} style={{ marginBottom: 16 }}>{saveMsg}</div>}

        <div className="kpis">
          <div className="kpi hero-kpi">
            <div className="label">ILMT coverage</div>
            <div className="value">{fmtPct(s.coveragePct)}%</div>
            <div className="sub">{nf.format(s.activeCovered)} of {nf.format(s.activeMachines)} active machines are in ILMT</div>
          </div>
          <div className="kpi">
            <div className="label">Active machines</div>
            <div className="value">{nf.format(s.activeMachines)}</div>
            <div className="sub">Active in at least one source, with no conflict</div>
          </div>
          <div className="kpi">
            <div className="label">Hostnames in ILMT</div>
            <div className="value">{nf.format(s.ilmtHostnames)}</div>
            <div className="sub">{nf.format(s.ilmtRecords)} records in the audit snapshot</div>
          </div>
          <div className="kpi">
            <div className="label">Machines with issues</div>
            <div className="value">{nf.format(issues)}</div>
            <div className="sub">out of {nf.format(result.rows.length)} hostnames analyzed</div>
          </div>
        </div>

        <div className="charts">
          <div className="card">
            <h3>Issues found</h3>
            <p className="card-sub">A machine can have more than one. Click a bar to filter the table.</p>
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
                      {nf.format(v)} machines · {pct}% of hostnames · {CATEGORY_HELP[c]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="card">
            <h3>Coverage by source</h3>
            <p className="card-sub">Active machines in each source that are also in ILMT.</p>
            {result.sources.filter((x) => x.key !== 'ilmt').map((x) => {
              const label = SOURCE_BY_KEY[x.key].label;
              if (!x.loaded) {
                return (
                  <div key={x.key} className="meter-row">
                    <div className="meter-top"><span>{label}</span><span className="muted">Not loaded</span></div>
                  </div>
                );
              }
              const pct = x.active ? (100 * x.activeInIlmt) / x.active : 0;
              return (
                <div key={x.key} className="meter-row">
                  <div className="meter-top">
                    <span>{label}</span>
                    <strong>{fmtPct(pct)}%</strong>
                  </div>
                  <div className="meter" role="img" aria-label={`${label}: ${x.activeInIlmt} of ${x.active} in ILMT`}>
                    <div style={{ width: `${pct}%` }} />
                  </div>
                  <div className="meter-note">
                    {nf.format(x.activeInIlmt)} of {nf.format(x.active)} active in ILMT · {nf.format(x.rows)} rows in the file
                    {x.ignored ? ` · ${nf.format(x.ignored)} skipped` : ''}
                  </div>
                  <span className="tip" role="tooltip">{nf.format(x.active - x.activeInIlmt)} active machines in {label} with no ILMT record</span>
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
