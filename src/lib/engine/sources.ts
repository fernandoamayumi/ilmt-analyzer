// Definição de cada fonte de dados: quais campos a análise usa e quais
// nomes de coluna são reconhecidos automaticamente.

export type SourceKey = 'ilmt' | 'vcenter' | 'servicenow' | 'tanium';

export interface FieldDef {
  key: string;
  label: string;
  required: boolean;
  candidates: string[];
}

export interface SourceDef {
  key: SourceKey;
  label: string;
  description: string;
  required: boolean;
  fields: FieldDef[];
}

export const SOURCES: SourceDef[] = [
  {
    key: 'ilmt',
    label: 'ILMT',
    description: 'Audit snapshot · hardware_inventory.csv',
    required: true,
    fields: [
      { key: 'hostname', label: 'Hostname', required: true, candidates: ['Computer Name', 'Computer', 'Hostname', 'Host Name'] },
      { key: 'computerId', label: 'Computer ID', required: false, candidates: ['Computer ID', 'Endpoint ID'] },
      { key: 'serverId', label: 'Server ID', required: true, candidates: ['Server ID', 'Server Name', 'Server'] },
      { key: 'lastScan', label: 'Último scan com sucesso', required: true, candidates: ['Last Successful Full Scan', 'Last Successful Scan', 'Last Software Scan', 'Last Scan'] },
      { key: 'lastSeen', label: 'Último contato', required: false, candidates: ['Last Seen', 'Last Contact', 'Last Report Time'] },
    ],
  },
  {
    key: 'vcenter',
    label: 'vCenter',
    description: 'RVTools · aba vInfo',
    required: false,
    fields: [
      { key: 'hostname', label: 'Nome da VM', required: true, candidates: ['VM', 'VM Name', 'Name', 'Virtual Machine'] },
      { key: 'powerstate', label: 'Power state', required: true, candidates: ['Powerstate', 'Power State', 'PowerState', 'State'] },
      { key: 'template', label: 'Template', required: false, candidates: ['Template', 'Is Template'] },
    ],
  },
  {
    key: 'servicenow',
    label: 'CMDB / ServiceNow',
    description: 'Tabela cmdb_ci_server',
    required: false,
    fields: [
      { key: 'hostname', label: 'Nome', required: true, candidates: ['name', 'Hostname', 'host_name', 'Host name'] },
      { key: 'installStatus', label: 'Install status', required: true, candidates: ['install_status', 'Install Status', 'Status'] },
      { key: 'operationalStatus', label: 'Operational status', required: false, candidates: ['operational_status', 'Operational status'] },
    ],
  },
  {
    key: 'tanium',
    label: 'Tanium',
    description: 'Exportação de ativos',
    required: false,
    fields: [
      { key: 'hostname', label: 'Computer Name', required: true, candidates: ['Computer Name', 'Hostname', 'Name'] },
      { key: 'lastSeen', label: 'Último contato', required: true, candidates: ['Last Seen', 'Last Registration', 'Last Seen At'] },
    ],
  },
];

export const SOURCE_BY_KEY = Object.fromEntries(SOURCES.map((s) => [s.key, s])) as Record<SourceKey, SourceDef>;

/** Mapeamento campo -> nome da coluna no arquivo. */
export type ColumnMap = Record<string, string>;

const simplify = (s: string) => s.toLowerCase().replace(/[\s_\-]/g, '');

/** Encontra automaticamente a coluna de cada campo pelo nome do cabeçalho. */
export function detectColumns(source: SourceKey, headers: string[]): ColumnMap {
  const map: ColumnMap = {};
  const byName = new Map(headers.map((h) => [simplify(h), h]));
  for (const field of SOURCE_BY_KEY[source].fields) {
    for (const c of field.candidates) {
      const hit = byName.get(simplify(c));
      if (hit) {
        map[field.key] = hit;
        break;
      }
    }
  }
  return map;
}

/** Campos obrigatórios que ainda não têm coluna. */
export function missingFields(source: SourceKey, map: ColumnMap): FieldDef[] {
  return SOURCE_BY_KEY[source].fields.filter((f) => f.required && !map[f.key]);
}
