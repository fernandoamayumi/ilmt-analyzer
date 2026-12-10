'use client';
import { useRef, useState } from 'react';
import { missingFields, type ColumnMap, type SourceDef } from '@/lib/engine/sources';
import type { Row } from '@/lib/engine/analyze';
import { nf } from '@/lib/labels';

export interface LoadedSource {
  fileName: string;
  size: number;
  headers: string[];
  rows: Row[];
  columns: ColumnMap;
  errors: string[];
}

interface Props {
  def: SourceDef;
  loaded: LoadedSource | null;
  loading: boolean;
  onFile: (file: File) => void;
  onClear: () => void;
  onColumn: (field: string, column: string) => void;
}

export function UploadCard({ def, loaded, loading, onFile, onClear, onColumn }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const missing = loaded ? missingFields(def.key, loaded.columns) : [];
  const empty = loaded && loaded.rows.length === 0;
  const hasError = !!loaded && (missing.length > 0 || !!empty);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f) onFile(f);
  };

  return (
    <div className={`upload ${loaded ? (hasError ? 'error' : 'loaded') : ''}`}>
      <div className="upload-head">
        <div>
          <h3>{def.label}</h3>
          <p>{def.description}</p>
        </div>
        <span className={`tag ${def.required ? 'req' : ''}`}>{def.required ? 'Obrigatório' : 'Opcional'}</span>
      </div>

      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        hidden
        onChange={(e) => { pick(e.target.files); e.target.value = ''; }}
        aria-label={`Arquivo ${def.label}`}
      />

      {!loaded ? (
        <div
          className={`drop ${over ? 'over' : ''}`}
          role="button"
          tabIndex={0}
          onClick={() => input.current?.click()}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}
        >
          <div>
            {loading ? 'Lendo arquivo…' : (<><strong>Selecionar arquivo CSV</strong><br />ou arraste e solte aqui</>)}
          </div>
        </div>
      ) : (
        <>
          <div className="file-info">
            <span className="name">{loaded.fileName}</span>
            <span className="meta">{nf.format(loaded.rows.length)} linhas</span>
          </div>

          <div className="mapping" aria-label="Colunas usadas na análise">
            {def.fields.map((f) => {
              const isMissing = f.required && !loaded.columns[f.key];
              return (
                <label key={f.key} className="mapping-row">
                  <span className={isMissing ? 'missing' : ''}>
                    {f.label}{f.required ? '' : ' (opcional)'}
                  </span>
                  <select value={loaded.columns[f.key] ?? ''} onChange={(e) => onColumn(f.key, e.target.value)}>
                    <option value="">{isMissing ? 'Escolha a coluna' : '—'}</option>
                    {loaded.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </label>
              );
            })}
          </div>

          {empty && <div className="msg">O arquivo não tem linhas de dados.</div>}
          {missing.length > 0 && (
            <div className="msg">Escolha a coluna de: {missing.map((m) => m.label).join(', ')}.</div>
          )}
          {loaded.errors.length > 0 && <div className="msg">{loaded.errors[0]}</div>}

          <div className="btn-row">
            <button type="button" className="btn btn-sm" onClick={() => input.current?.click()}>Trocar arquivo</button>
            <button type="button" className="btn btn-sm" onClick={onClear}>Remover</button>
          </div>
        </>
      )}
    </div>
  );
}
