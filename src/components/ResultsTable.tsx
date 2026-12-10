'use client';
import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, type Category, type ResultRow } from '@/lib/engine/analyze';
import { ACTION_DISPLAY, CATEGORY_TONE, STATUS_DISPLAY, categoryDisplay, nf } from '@/lib/labels';

const PAGE = 50;

interface Props {
  rows: ResultRow[];
  staleDays: number;
  filter: Category | null;
  onFilter: (c: Category | null) => void;
}

const State = ({ v }: { v: ResultRow['vcenter'] }) => <span className={`state ${v ?? 'Ausente'}`}>{v ?? 'Ausente'}</span>;

export function ResultsTable({ rows, staleDays, filter, onFilter }: Props) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const term = q.trim().toUpperCase();
    return rows.filter((r) =>
      (!filter || r.categoria === filter || r.inconsistencias.includes(filter)) &&
      (!status || r.statusAmbiente === status) &&
      (!term || r.hostname.includes(term) || r.ilmtServerId.toUpperCase().includes(term)),
    );
  }, [rows, filter, status, q]);

  useEffect(() => setPage(0), [filter, status, q]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const view = filtered.slice(page * PAGE, page * PAGE + PAGE);
  const countOf = (c: Category) => rows.filter((r) => r.categoria === c || r.inconsistencias.includes(c)).length;

  return (
    <div>
      <div className="section-head" style={{ marginBottom: 12 }}>
        <h2>Máquinas</h2>
        <p>{nf.format(filtered.length)} de {nf.format(rows.length)} hostnames</p>
      </div>

      <div className="chips" role="group" aria-label="Filtrar por categoria">
        <button type="button" className="chip" aria-pressed={!filter} onClick={() => onFilter(null)}>Todas</button>
        {CATEGORIES.map((c) => (
          <button key={c} type="button" className="chip" aria-pressed={filter === c} onClick={() => onFilter(filter === c ? null : c)}>
            {categoryDisplay(c, staleDays)} ({nf.format(countOf(c))})
          </button>
        ))}
      </div>

      <div className="toolbar">
        <label className="sr-only" htmlFor="busca">Buscar</label>
        <input id="busca" type="search" placeholder="Buscar hostname ou Server ID" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="sr-only" htmlFor="status">Status no ambiente</label>
        <select id="status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todos os status</option>
          {Object.entries(STATUS_DISPLAY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="empty">Nenhuma máquina encontrada com esses filtros.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Hostname</th>
                <th>Categoria</th>
                <th>Outras inconsistências</th>
                <th>ILMT</th>
                <th>Server ID</th>
                <th>Último scan</th>
                <th>vCenter</th>
                <th>ServiceNow</th>
                <th>Tanium</th>
                <th>Ambiente</th>
                <th>Ação recomendada</th>
              </tr>
            </thead>
            <tbody>
              {view.map((r) => (
                <tr key={r.hostname}>
                  <td className="mono"><strong>{r.hostname}</strong></td>
                  <td><span className={`badge tone-${CATEGORY_TONE[r.categoria]}`}>{categoryDisplay(r.categoria, staleDays)}</span></td>
                  <td className="muted">{r.inconsistencias.slice(1).map((c) => categoryDisplay(c, staleDays)).join(', ') || '—'}</td>
                  <td title={r.ilmtComputerNames.join('\n')}>
                    {r.noIlmt ? `${r.qtdRegistrosIlmt} ${r.qtdRegistrosIlmt > 1 ? 'registros' : 'registro'}` : <span className="muted">Ausente</span>}
                  </td>
                  <td className="mono">{r.ilmtServerId || <span className="muted">—</span>}</td>
                  <td>
                    {r.ilmtUltimoScan ? (
                      <>{r.ilmtUltimoScan.slice(0, 10)}<br /><span className="muted">{r.diasSemScan} dias</span></>
                    ) : <span className="muted">—</span>}
                  </td>
                  <td><State v={r.vcenter} /></td>
                  <td><State v={r.servicenow} /></td>
                  <td><State v={r.tanium} /></td>
                  <td>{STATUS_DISPLAY[r.statusAmbiente]}</td>
                  <td className="action">{ACTION_DISPLAY[r.categoria]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="pager">
          <span>Página {page + 1} de {pages}</span>
          <div className="btn-row">
            <button type="button" className="btn btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
            <button type="button" className="btn btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Próxima</button>
          </div>
        </div>
      )}
    </div>
  );
}
