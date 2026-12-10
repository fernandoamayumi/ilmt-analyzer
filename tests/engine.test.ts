import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { analyze, DEFAULT_CONFIG, type AnalysisInput } from '@/lib/engine/analyze';
import { parseCsv } from '@/lib/engine/parse';
import { detectColumns, missingFields, type SourceKey } from '@/lib/engine/sources';
import { summaryRecords, toOutputRecord } from '@/lib/engine/export';
import { normalizeHostname, parseDate } from '@/lib/engine/normalize';

const DATA = path.resolve(import.meta.dirname, '..', 'dados-exemplo');
const read = (...p: string[]) => parseCsv(readFileSync(path.join(DATA, ...p), 'utf8'));
const snapshot = readdirSync(path.join(DATA, 'ilmt'))[0];

function load(key: SourceKey, ...p: string[]) {
  const csv = read(...p);
  const columns = detectColumns(key, csv.headers);
  expect(missingFields(key, columns)).toEqual([]);
  return { rows: csv.rows, columns };
}

const input: AnalysisInput = {
  ilmt: load('ilmt', 'ilmt', snapshot, 'hardware_inventory.csv'),
  vcenter: load('vcenter', 'vcenter', 'vcenter_vinfo.csv'),
  servicenow: load('servicenow', 'servicenow', 'cmdb_ci_server.csv'),
  tanium: load('tanium', 'tanium', 'tanium_assets.csv'),
};
const result = analyze(input, { ...DEFAULT_CONFIG, referenceDate: new Date(2026, 9, 29, 23, 0, 0) });

describe('análise com os dados de exemplo', () => {
  it('gera exatamente o output esperado', () => {
    const expected = read('output-esperado', 'resultado_analise.csv').rows;
    const actual = result.rows.map((r) => {
      const rec = toOutputRecord(r, 90);
      return Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, String(v)]));
    });
    const byHost = (rows: Record<string, string>[]) => Object.fromEntries(rows.map((r) => [r.Hostname, r]));
    expect(actual.length).toBe(expected.length);
    expect(byHost(actual)).toEqual(byHost(expected));
  });

  it('gera exatamente o resumo esperado', () => {
    const expected = read('output-esperado', 'resumo_analise.csv').rows;
    const actual = summaryRecords(result).map((r) => ({ Grupo: r.Grupo, Indicador: r.Indicador, Valor: String(r.Valor) }));
    expect(actual).toEqual(expected);
  });
});

describe('padronização', () => {
  it('remove domínio e espaços e ignora maiúsculas', () => {
    expect(normalizeHostname(' srvapp001.corp.cliente.local ')).toBe('SRVAPP001');
    expect(normalizeHostname('SRVAPP001 ')).toBe('SRVAPP001');
  });
  it('lê datas ISO, brasileiras e americanas', () => {
    expect(parseDate('2026-10-29 23:00:00')?.getDate()).toBe(29);
    expect(parseDate('05/03/2026 10:00')?.getMonth()).toBe(2); // 5 de março
    expect(parseDate('10/29/2026 11:00 PM')?.getHours()).toBe(23);
  });
});
