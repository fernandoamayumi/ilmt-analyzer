import Papa from 'papaparse';
import { CATEGORIES, ISSUE_CATEGORIES, categoryLabel, type AnalysisResult, type ResultRow } from './analyze';
import { SOURCE_BY_KEY } from './sources';

const state = (s: ResultRow['vcenter']) => s ?? 'Ausente';

/** Linha no mesmo layout do output esperado. */
export function toOutputRecord(r: ResultRow, staleDays: number): Record<string, string | number> {
  return {
    Hostname: r.hostname,
    Categoria: categoryLabel(r.categoria, staleDays),
    Inconsistencias: r.inconsistencias.map((c) => categoryLabel(c, staleDays)).join('; '),
    No_ILMT: r.noIlmt ? 'Sim' : 'Nao',
    Qtd_Registros_ILMT: r.qtdRegistrosIlmt,
    ILMT_Computer_Name: r.ilmtComputerNames.join(' | '),
    ILMT_Computer_ID: r.ilmtComputerIds.join(' | '),
    ILMT_Server_ID: r.ilmtServerId,
    ILMT_Ultimo_Scan: r.ilmtUltimoScan,
    Dias_Sem_Scan: r.diasSemScan ?? '',
    vCenter: state(r.vcenter),
    ServiceNow: state(r.servicenow),
    Tanium: state(r.tanium),
    Status_Ambiente: r.statusAmbiente,
    Acao_Recomendada: r.acao,
  };
}

export function summaryRecords(res: AnalysisResult): { Grupo: string; Indicador: string; Valor: string | number }[] {
  const s = res.summary;
  const d = res.config.staleDays;
  const out = [
    { Grupo: 'Geral', Indicador: 'Registros no ILMT (hardware_inventory)', Valor: s.ilmtRecords },
    { Grupo: 'Geral', Indicador: 'Hostnames unicos no ILMT', Valor: s.ilmtHostnames },
    { Grupo: 'Geral', Indicador: 'Maquinas ativas no ambiente', Valor: s.activeMachines },
    { Grupo: 'Geral', Indicador: 'Maquinas ativas cobertas pelo ILMT', Valor: s.activeCovered },
    { Grupo: 'Geral', Indicador: 'Cobertura do ILMT (%)', Valor: s.coveragePct.toFixed(1) } as { Grupo: string; Indicador: string; Valor: string | number },
  ];
  for (const src of res.sources.filter((x) => x.key !== 'ilmt' && x.loaded)) {
    const label = src.key === 'servicenow' ? 'ServiceNow' : SOURCE_BY_KEY[src.key].label;
    out.push({ Grupo: `Fonte: ${label}`, Indicador: 'Maquinas ativas na fonte', Valor: src.active });
    out.push({ Grupo: `Fonte: ${label}`, Indicador: 'Encontradas no ILMT', Valor: src.activeInIlmt });
  }
  for (const c of CATEGORIES) out.push({ Grupo: 'Categoria principal', Indicador: categoryLabel(c, d), Valor: s.byCategory[c] });
  for (const c of ISSUE_CATEGORIES) out.push({ Grupo: 'Inconsistencia (total, pode repetir)', Indicador: categoryLabel(c, d), Valor: s.byIssue[c] });
  return out;
}

export function resultToCsv(res: AnalysisResult): string {
  return '﻿' + Papa.unparse(res.rows.map((r) => toOutputRecord(r, res.config.staleDays)), { quotes: true, newline: '\r\n' });
}

export function summaryToCsv(res: AnalysisResult): string {
  return '﻿' + Papa.unparse(summaryRecords(res), { quotes: true, newline: '\r\n' });
}

const GREEN = 'FF86BC25';
const BLACK = 'FF000000';

/** Excel com aba de resumo, aba com tudo e uma aba por inconsistência. */
export async function resultToXlsx(res: AnalysisResult, cliente: string): Promise<Blob> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ILMT Analyzer';
  wb.created = new Date();

  const addSheet = (name: string, records: Record<string, string | number>[]) => {
    const ws = wb.addWorksheet(name.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
    const headers = records.length ? Object.keys(records[0]) : ['Sem registros'];
    ws.columns = headers.map((h) => ({ header: h, key: h, width: Math.min(60, Math.max(12, h.length + 4)) }));
    records.forEach((r) => ws.addRow(r));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BLACK } };
    head.border = { bottom: { style: 'medium', color: { argb: GREEN } } };
    if (records.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
    return ws;
  };

  const resumo = addSheet('Resumo', [
    { Grupo: 'Analise', Indicador: 'Cliente', Valor: cliente || '-' },
    { Grupo: 'Analise', Indicador: 'Data de referencia', Valor: res.config.referenceDate.slice(0, 10) },
    ...summaryRecords(res),
  ]);
  resumo.getColumn(2).width = 45;

  const d = res.config.staleDays;
  addSheet('Todas as maquinas', res.rows.map((r) => toOutputRecord(r, d)));
  for (const c of ISSUE_CATEGORIES) {
    const rows = res.rows.filter((r) => r.inconsistencias.includes(c));
    addSheet(categoryLabel(c, d).replace(/[\\/*?:[\]]/g, ''), rows.map((r) => toOutputRecord(r, d)));
  }

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
