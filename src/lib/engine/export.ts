import Papa from 'papaparse';
import { CATEGORIES, ISSUE_CATEGORIES, categoryLabel, type AnalysisResult, type ResultRow } from './analyze';
import { SOURCE_BY_KEY } from './sources';
import { ACTION_DISPLAY, STATUS_DISPLAY, categoryDisplay, stateDisplay } from '../labels';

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

/** English row for the files people download (same content as toOutputRecord). */
export function toEnglishRecord(r: ResultRow, staleDays: number): Record<string, string | number> {
  return {
    Hostname: r.hostname,
    Category: categoryDisplay(r.categoria, staleDays),
    Issues: r.inconsistencias.map((c) => categoryDisplay(c, staleDays)).join('; '),
    In_ILMT: r.noIlmt ? 'Yes' : 'No',
    ILMT_Records: r.qtdRegistrosIlmt,
    ILMT_Computer_Name: r.ilmtComputerNames.join(' | '),
    ILMT_Computer_ID: r.ilmtComputerIds.join(' | '),
    ILMT_Server_ID: r.ilmtServerId,
    ILMT_Last_Scan: r.ilmtUltimoScan,
    Days_Since_Scan: r.diasSemScan ?? '',
    vCenter: stateDisplay(r.vcenter),
    ServiceNow: stateDisplay(r.servicenow),
    Tanium: stateDisplay(r.tanium),
    Environment_Status: STATUS_DISPLAY[r.statusAmbiente],
    Recommended_Action: ACTION_DISPLAY[r.categoria],
  };
}

export function summaryRecordsEn(res: AnalysisResult): { Group: string; Metric: string; Value: string | number }[] {
  const s = res.summary;
  const d = res.config.staleDays;
  const out: { Group: string; Metric: string; Value: string | number }[] = [
    { Group: 'Overall', Metric: 'ILMT records (hardware_inventory)', Value: s.ilmtRecords },
    { Group: 'Overall', Metric: 'Unique hostnames in ILMT', Value: s.ilmtHostnames },
    { Group: 'Overall', Metric: 'Active machines in the environment', Value: s.activeMachines },
    { Group: 'Overall', Metric: 'Active machines covered by ILMT', Value: s.activeCovered },
    { Group: 'Overall', Metric: 'ILMT coverage (%)', Value: s.coveragePct.toFixed(1) },
  ];
  for (const src of res.sources.filter((x) => x.key !== 'ilmt' && x.loaded)) {
    const label = src.key === 'servicenow' ? 'ServiceNow' : SOURCE_BY_KEY[src.key].label;
    out.push({ Group: `Source: ${label}`, Metric: 'Active machines in the source', Value: src.active });
    out.push({ Group: `Source: ${label}`, Metric: 'Found in ILMT', Value: src.activeInIlmt });
  }
  for (const c of CATEGORIES) out.push({ Group: 'Main category', Metric: categoryDisplay(c, d), Value: s.byCategory[c] });
  for (const c of ISSUE_CATEGORIES) out.push({ Group: 'Issue (total, may overlap)', Metric: categoryDisplay(c, d), Value: s.byIssue[c] });
  return out;
}

export function resultToCsv(res: AnalysisResult): string {
  return '﻿' + Papa.unparse(res.rows.map((r) => toEnglishRecord(r, res.config.staleDays)), { quotes: true, newline: '\r\n' });
}

export function summaryToCsv(res: AnalysisResult): string {
  return '﻿' + Papa.unparse(summaryRecordsEn(res), { quotes: true, newline: '\r\n' });
}

const ACCENT = 'FF2DD4BF';
const BLACK = 'FF000000';

/** Excel workbook: a summary sheet, a sheet with every machine and one sheet per issue. */
export async function resultToXlsx(res: AnalysisResult, cliente: string): Promise<Blob> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ILMT Analyzer';
  wb.created = new Date();

  const addSheet = (name: string, records: Record<string, string | number>[]) => {
    const ws = wb.addWorksheet(name.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
    const headers = records.length ? Object.keys(records[0]) : ['No records'];
    ws.columns = headers.map((h) => ({ header: h, key: h, width: Math.min(60, Math.max(12, h.length + 4)) }));
    records.forEach((r) => ws.addRow(r));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BLACK } };
    head.border = { bottom: { style: 'medium', color: { argb: ACCENT } } };
    if (records.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
    return ws;
  };

  const summary = addSheet('Summary', [
    { Group: 'Analysis', Metric: 'Client', Value: cliente || '-' },
    { Group: 'Analysis', Metric: 'Reference date', Value: res.config.referenceDate.slice(0, 10) },
    ...summaryRecordsEn(res),
  ]);
  summary.getColumn(2).width = 45;

  const d = res.config.staleDays;
  addSheet('All machines', res.rows.map((r) => toEnglishRecord(r, d)));
  for (const c of ISSUE_CATEGORIES) {
    const rows = res.rows.filter((r) => r.inconsistencias.includes(c));
    addSheet(categoryDisplay(c, d).replace(/[\\/*?:[\]]/g, ''), rows.map((r) => toEnglishRecord(r, d)));
  }

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
