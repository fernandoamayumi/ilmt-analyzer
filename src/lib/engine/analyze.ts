import { daysBetween, formatDate, normalizeHostname, parseDate } from './normalize';
import type { ColumnMap, SourceKey } from './sources';

export type Row = Record<string, string>;
export type SourceState = 'Ativo' | 'Inativo';
export type EnvStatus = 'Ativo' | 'Inativo' | 'Conflito' | 'Nao encontrado';

export const CATEGORIES = [
  'Conflito entre fontes',
  'ILMT sem ambiente ativo',
  'Ambiente sem ILMT',
  'TLM_VM',
  'Duplicado no ILMT',
  'Scan antigo',
  'Inativo - sem acao',
  'OK',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Categorias que representam inconsistência (as duas últimas não exigem ação). */
export const ISSUE_CATEGORIES = CATEGORIES.slice(0, 6) as Category[];

export const ACTIONS: Record<Category, string> = {
  'Conflito entre fontes': 'Validar com o cliente o status real da maquina',
  'ILMT sem ambiente ativo': 'Confirmar desativacao e decomissionar o computador no ILMT',
  'Ambiente sem ILMT': 'Instalar o agente BigFix/ILMT (falha de totalidade)',
  TLM_VM: 'Registrar o VM Manager (vCenter) no ILMT para associar a VM ao host',
  'Duplicado no ILMT': 'Remover o registro duplicado mais antigo no ILMT',
  'Scan antigo': 'Investigar falha do scan de software e reexecutar',
  'Inativo - sem acao': 'Nenhuma',
  OK: 'Nenhuma',
};

export interface AnalysisConfig {
  referenceDate: Date;
  staleDays: number; // scan antigo: mais de N dias
  taniumActiveDays: number; // Tanium ativo: visto nos últimos N dias
}

export const DEFAULT_CONFIG: Omit<AnalysisConfig, 'referenceDate'> = { staleDays: 90, taniumActiveDays: 30 };

export interface SourceInput {
  rows: Row[];
  columns: ColumnMap;
}
export type AnalysisInput = { ilmt: SourceInput } & Partial<Record<Exclude<SourceKey, 'ilmt'>, SourceInput>>;

export interface ResultRow {
  hostname: string;
  categoria: Category;
  inconsistencias: Category[];
  noIlmt: boolean;
  qtdRegistrosIlmt: number;
  ilmtComputerNames: string[];
  ilmtComputerIds: string[];
  ilmtServerId: string;
  ilmtUltimoScan: string;
  diasSemScan: number | null;
  vcenter: SourceState | null; // null = ausente na fonte
  servicenow: SourceState | null;
  tanium: SourceState | null;
  statusAmbiente: EnvStatus;
  acao: string;
}

export interface SourceStats {
  key: SourceKey;
  loaded: boolean;
  rows: number;
  ignored: number; // linhas sem hostname ou templates
  active: number;
  activeInIlmt: number;
}

export interface AnalysisResult {
  rows: ResultRow[];
  summary: {
    ilmtRecords: number;
    ilmtHostnames: number;
    activeMachines: number;
    activeCovered: number;
    coveragePct: number;
    byCategory: Record<Category, number>;
    byIssue: Record<Category, number>;
  };
  sources: SourceStats[];
  config: { referenceDate: string; staleDays: number; taniumActiveDays: number };
}

interface IlmtRecord {
  computerName: string;
  computerId: string;
  serverId: string;
  lastScanRaw: string;
  lastScan: Date | null;
}
interface Entry {
  ilmt: IlmtRecord[];
  vcenter: SourceState | null;
  servicenow: SourceState | null;
  tanium: SourceState | null;
}

const TRUE_VALUES = new Set(['true', 'yes', 'sim', '1', 'y', 's']);
const merge = (old: SourceState | null, next: SourceState): SourceState => (old === 'Ativo' ? 'Ativo' : next);

export function analyze(input: AnalysisInput, config: AnalysisConfig): AnalysisResult {
  const ref = config.referenceDate;
  const index = new Map<string, Entry>();
  const entry = (key: string) => {
    let e = index.get(key);
    if (!e) {
      e = { ilmt: [], vcenter: null, servicenow: null, tanium: null };
      index.set(key, e);
    }
    return e;
  };
  const stats: Record<SourceKey, SourceStats> = {
    ilmt: { key: 'ilmt', loaded: true, rows: input.ilmt.rows.length, ignored: 0, active: 0, activeInIlmt: 0 },
    vcenter: { key: 'vcenter', loaded: !!input.vcenter, rows: input.vcenter?.rows.length ?? 0, ignored: 0, active: 0, activeInIlmt: 0 },
    servicenow: { key: 'servicenow', loaded: !!input.servicenow, rows: input.servicenow?.rows.length ?? 0, ignored: 0, active: 0, activeInIlmt: 0 },
    tanium: { key: 'tanium', loaded: !!input.tanium, rows: input.tanium?.rows.length ?? 0, ignored: 0, active: 0, activeInIlmt: 0 },
  };

  // ILMT
  const ic = input.ilmt.columns;
  for (const r of input.ilmt.rows) {
    const key = normalizeHostname(r[ic.hostname]);
    if (!key) { stats.ilmt.ignored++; continue; }
    const lastScanRaw = (r[ic.lastScan] ?? '').trim();
    entry(key).ilmt.push({
      computerName: (r[ic.hostname] ?? '').trim(),
      computerId: ic.computerId ? (r[ic.computerId] ?? '').trim() : '',
      serverId: (r[ic.serverId] ?? '').trim(),
      lastScanRaw,
      lastScan: parseDate(lastScanRaw),
    });
  }

  // vCenter: ligada = ativa; templates são ignorados
  if (input.vcenter) {
    const c = input.vcenter.columns;
    for (const r of input.vcenter.rows) {
      const key = normalizeHostname(r[c.hostname]);
      const isTemplate = c.template ? TRUE_VALUES.has((r[c.template] ?? '').trim().toLowerCase()) : false;
      if (!key || isTemplate) { stats.vcenter.ignored++; continue; }
      const p = (r[c.powerstate] ?? '').trim().toLowerCase().replace(/\s/g, '');
      const on = p === 'poweredon' || p === 'on' || p === 'ligada' || p === 'running';
      const e = entry(key);
      e.vcenter = merge(e.vcenter, on ? 'Ativo' : 'Inativo');
    }
  }

  // ServiceNow: Installed + Operational = ativa
  if (input.servicenow) {
    const c = input.servicenow.columns;
    for (const r of input.servicenow.rows) {
      const key = normalizeHostname(r[c.hostname]);
      if (!key) { stats.servicenow.ignored++; continue; }
      const inst = (r[c.installStatus] ?? '').trim().toLowerCase();
      const op = c.operationalStatus ? (r[c.operationalStatus] ?? '').trim().toLowerCase() : 'operational';
      const active = (inst === 'installed' || inst === '1') && (op === 'operational' || op === '1');
      const e = entry(key);
      e.servicenow = merge(e.servicenow, active ? 'Ativo' : 'Inativo');
    }
  }

  // Tanium: visto nos últimos N dias = ativa
  if (input.tanium) {
    const c = input.tanium.columns;
    for (const r of input.tanium.rows) {
      const key = normalizeHostname(r[c.hostname]);
      if (!key) { stats.tanium.ignored++; continue; }
      const seen = parseDate(r[c.lastSeen]);
      const active = !!seen && (ref.getTime() - seen.getTime()) / 86_400_000 <= config.taniumActiveDays;
      const e = entry(key);
      e.tanium = merge(e.tanium, active ? 'Ativo' : 'Inativo');
    }
  }

  const rows: ResultRow[] = [];
  for (const [hostname, e] of index) {
    const states = [e.vcenter, e.servicenow, e.tanium].filter((s): s is SourceState => s !== null);
    const hasA = states.includes('Ativo');
    const hasI = states.includes('Inativo');
    const status: EnvStatus =
      states.length === 0 ? 'Nao encontrado' : hasA && hasI ? 'Conflito' : hasA ? 'Ativo' : 'Inativo';

    const inIlmt = e.ilmt.length > 0;
    const sorted = [...e.ilmt].sort((a, b) => (b.lastScan?.getTime() ?? -Infinity) - (a.lastScan?.getTime() ?? -Infinity));
    const latest = sorted[0];
    const days = latest?.lastScan ? daysBetween(latest.lastScan, ref) : null;

    const flags: Category[] = [];
    if (status === 'Conflito') flags.push('Conflito entre fontes');
    if (inIlmt && (status === 'Inativo' || status === 'Nao encontrado')) flags.push('ILMT sem ambiente ativo');
    if (!inIlmt && status === 'Ativo') flags.push('Ambiente sem ILMT');
    if (e.ilmt.some((r) => r.serverId.toUpperCase().startsWith('TLM_VM'))) flags.push('TLM_VM');
    if (e.ilmt.length > 1) flags.push('Duplicado no ILMT');
    if (inIlmt && (days === null || days > config.staleDays)) flags.push('Scan antigo');

    const categoria: Category = flags[0] ?? (inIlmt ? 'OK' : 'Inativo - sem acao');
    rows.push({
      hostname,
      categoria,
      inconsistencias: flags,
      noIlmt: inIlmt,
      qtdRegistrosIlmt: e.ilmt.length,
      ilmtComputerNames: sorted.map((r) => r.computerName),
      ilmtComputerIds: sorted.map((r) => r.computerId),
      ilmtServerId: latest?.serverId ?? '',
      ilmtUltimoScan: latest?.lastScanRaw ?? '',
      diasSemScan: days,
      vcenter: e.vcenter,
      servicenow: e.servicenow,
      tanium: e.tanium,
      statusAmbiente: status,
      acao: ACTIONS[categoria],
    });
  }

  rows.sort((a, b) => CATEGORIES.indexOf(a.categoria) - CATEGORIES.indexOf(b.categoria) || a.hostname.localeCompare(b.hostname));

  const count = (pred: (r: ResultRow) => boolean) => rows.filter(pred).length;
  const active = rows.filter((r) => r.statusAmbiente === 'Ativo');
  const covered = active.filter((r) => r.noIlmt).length;
  for (const key of ['vcenter', 'servicenow', 'tanium'] as const) {
    stats[key].active = count((r) => r[key] === 'Ativo');
    stats[key].activeInIlmt = count((r) => r[key] === 'Ativo' && r.noIlmt);
  }
  stats.ilmt.active = count((r) => r.noIlmt && r.statusAmbiente === 'Ativo');
  stats.ilmt.activeInIlmt = stats.ilmt.active;

  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, count((r) => r.categoria === c)])) as Record<Category, number>;
  const byIssue = Object.fromEntries(CATEGORIES.map((c) => [c, count((r) => r.inconsistencias.includes(c))])) as Record<Category, number>;

  return {
    rows,
    summary: {
      ilmtRecords: input.ilmt.rows.length - stats.ilmt.ignored,
      ilmtHostnames: count((r) => r.noIlmt),
      activeMachines: active.length,
      activeCovered: covered,
      coveragePct: active.length ? Math.round((1000 * covered) / active.length) / 10 : 0,
      byCategory,
      byIssue,
    },
    sources: [stats.ilmt, stats.vcenter, stats.servicenow, stats.tanium],
    config: { referenceDate: formatDate(ref), staleDays: config.staleDays, taniumActiveDays: config.taniumActiveDays },
  };
}

/** Nome da categoria como aparece no arquivo exportado. */
export function categoryLabel(c: Category, staleDays: number): string {
  return c === 'Scan antigo' ? `Scan antigo (>${staleDays} dias)` : c;
}
