'use client';
import { useEffect, useMemo, useState } from 'react';
import { UploadCard, type LoadedSource } from './UploadCard';
import { Results } from './Results';
import { analyze, DEFAULT_CONFIG, type AnalysisInput, type AnalysisResult } from '@/lib/engine/analyze';
import { parseCsv, readFileText } from '@/lib/engine/parse';
import { detectColumns, missingFields, SOURCES, type SourceKey } from '@/lib/engine/sources';

type Loaded = Record<SourceKey, LoadedSource | null>;
const EMPTY: Loaded = { ilmt: null, vcenter: null, servicenow: null, tanium: null };
const SAMPLE_FILES: Record<SourceKey, string> = {
  ilmt: 'hardware_inventory.csv',
  vcenter: 'vcenter_vinfo.csv',
  servicenow: 'cmdb_ci_server.csv',
  tanium: 'tanium_assets.csv',
};

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function Workspace({ historyEnabled }: { historyEnabled: boolean }) {
  const [loaded, setLoaded] = useState<Loaded>(EMPTY);
  const [loading, setLoading] = useState<SourceKey | null>(null);
  const [cliente, setCliente] = useState('');
  const [refDate, setRefDate] = useState(todayIso);
  const [staleDays, setStaleDays] = useState(DEFAULT_CONFIG.staleDays);
  const [taniumDays, setTaniumDays] = useState(DEFAULT_CONFIG.taniumActiveDays);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFile = async (key: SourceKey, file: File) => {
    setLoading(key);
    setError(null);
    try {
      const csv = parseCsv(await readFileText(file));
      setLoaded((prev) => ({
        ...prev,
        [key]: { fileName: file.name, size: file.size, headers: csv.headers, rows: csv.rows, columns: detectColumns(key, csv.headers), errors: csv.errors },
      }));
      setResult(null);
    } catch (e) {
      setError(`Não foi possível ler ${file.name}: ${(e as Error).message}`);
    } finally {
      setLoading(null);
    }
  };

  const [pendingRun, setPendingRun] = useState(false);

  // Carrega os arquivos fictícios de /public/exemplo (data de referência do exemplo: 29/10/2026).
  const loadSample = async (autoRun: boolean) => {
    setError(null);
    try {
      const entries = await Promise.all(
        (Object.entries(SAMPLE_FILES) as [SourceKey, string][]).map(async ([key, name]) => {
          const res = await fetch(`/exemplo/${name}`);
          if (!res.ok) throw new Error(`${name} não encontrado`);
          const csv = parseCsv(await res.text());
          const src: LoadedSource = { fileName: name, size: 0, headers: csv.headers, rows: csv.rows, columns: detectColumns(key, csv.headers), errors: csv.errors };
          return [key, src] as const;
        }),
      );
      setLoaded(Object.fromEntries(entries) as Loaded);
      setCliente('Cliente Exemplo S.A.');
      setRefDate('2026-10-29');
      setResult(null);
      if (autoRun) setPendingRun(true);
    } catch (e) {
      setError(`Não foi possível carregar os dados de exemplo: ${(e as Error).message}`);
    }
  };

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('exemplo')) loadSample(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setColumn = (key: SourceKey, field: string, column: string) => {
    setLoaded((prev) => {
      const s = prev[key];
      if (!s) return prev;
      const columns = { ...s.columns };
      if (column) columns[field] = column; else delete columns[field];
      return { ...prev, [key]: { ...s, columns } };
    });
    setResult(null);
  };

  const problems = useMemo(() => {
    const list: string[] = [];
    if (!loaded.ilmt) list.push('Envie o arquivo do ILMT.');
    for (const s of SOURCES) {
      const l = loaded[s.key];
      if (l && (missingFields(s.key, l.columns).length || !l.rows.length)) list.push(`Revise o arquivo de ${s.label}.`);
    }
    if (!refDate) list.push('Informe a data de referência.');
    return list;
  }, [loaded, refDate]);

  const run = () => {
    setError(null);
    try {
      const pack = (k: SourceKey) => (loaded[k] ? { rows: loaded[k]!.rows, columns: loaded[k]!.columns } : undefined);
      const input: AnalysisInput = { ilmt: pack('ilmt')!, vcenter: pack('vcenter'), servicenow: pack('servicenow'), tanium: pack('tanium') };
      const [y, m, d] = refDate.split('-').map(Number);
      setResult(analyze(input, { referenceDate: new Date(y, m - 1, d, 23, 59, 59), staleDays, taniumActiveDays: taniumDays }));
      requestAnimationFrame(() => document.getElementById('resultado')?.scrollIntoView({ behavior: 'smooth' }));
    } catch (e) {
      setError(`Erro ao executar a análise: ${(e as Error).message}`);
    }
  };

  useEffect(() => {
    if (pendingRun && loaded.ilmt) {
      setPendingRun(false);
      run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRun, loaded]);

  const sourcesLoaded =SOURCES.filter((s) => s.key !== 'ilmt' && loaded[s.key]).length;

  return (
    <>
      <section className="section">
        <div className="container">
          <div className="section-head">
            <h2>Arquivos</h2>
            <p>O ILMT é obrigatório. Envie as fontes do ambiente ativo que tiver: a análise usa as que estiverem disponíveis.</p>
          </div>

          <div className="btn-row" style={{ alignItems: 'flex-end', marginBottom: 24 }}>
            <div className="field" style={{ flex: '1 1 260px', maxWidth: 480 }}>
              <label htmlFor="cliente">Cliente</label>
              <input id="cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Nome do cliente" />
            </div>
            <button type="button" className="btn btn-sm" onClick={() => loadSample(false)}>Carregar dados de exemplo</button>
          </div>

          <div className="uploads">
            {SOURCES.map((def) => (
              <UploadCard
                key={def.key}
                def={def}
                loaded={loaded[def.key]}
                loading={loading === def.key}
                onFile={(f) => loadFile(def.key, f)}
                onClear={() => { setLoaded((p) => ({ ...p, [def.key]: null })); setResult(null); }}
                onColumn={(field, col) => setColumn(def.key, field, col)}
              />
            ))}
          </div>

          <div className="run-bar">
            <div className="fields">
              <div className="field">
                <label htmlFor="ref">Data de referência</label>
                <input id="ref" type="date" value={refDate} onChange={(e) => { setRefDate(e.target.value); setResult(null); }} />
                <div className="hint">Use a data final do audit snapshot</div>
              </div>
              <div className="field">
                <label htmlFor="stale">Scan antigo após (dias)</label>
                <input id="stale" type="number" min={1} value={staleDays} onChange={(e) => { setStaleDays(Math.max(1, +e.target.value || 1)); setResult(null); }} />
              </div>
              <div className="field">
                <label htmlFor="tan">Tanium ativo até (dias)</label>
                <input id="tan" type="number" min={1} value={taniumDays} onChange={(e) => { setTaniumDays(Math.max(1, +e.target.value || 1)); setResult(null); }} />
              </div>
            </div>
            <div style={{ display: 'grid', gap: 6, justifyItems: 'end' }}>
              <button type="button" className="btn btn-primary" disabled={problems.length > 0} onClick={run}>
                Executar análise
              </button>
              <span className="step">
                {problems[0] ?? `ILMT + ${sourcesLoaded} ${sourcesLoaded === 1 ? 'fonte' : 'fontes'} do ambiente`}
              </span>
            </div>
          </div>
          {error && <div className="msg" style={{ marginTop: 16 }}>{error}</div>}
        </div>
      </section>

      {result && (
        <Results
          result={result}
          cliente={cliente}
          historyEnabled={historyEnabled}
          files={Object.fromEntries(SOURCES.filter((s) => loaded[s.key]).map((s) => [s.key, loaded[s.key]!.fileName]))}
        />
      )}
    </>
  );
}
