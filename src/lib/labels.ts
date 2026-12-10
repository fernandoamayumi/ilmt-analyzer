import type { Category, EnvStatus, SourceState } from './engine/analyze';

// The engine keeps its original category keys (they match the hand-checked expected output
// used by the tests). Everything people see goes through the English labels below.

export type Tone = 'good' | 'warning' | 'serious' | 'critical' | 'neutral';

export const CATEGORY_TONE: Record<Category, Tone> = {
  'Ambiente sem ILMT': 'critical',
  'Conflito entre fontes': 'serious',
  'ILMT sem ambiente ativo': 'serious',
  TLM_VM: 'warning',
  'Duplicado no ILMT': 'warning',
  'Scan antigo': 'warning',
  'Inativo - sem acao': 'neutral',
  OK: 'good',
};

export function categoryDisplay(c: Category, staleDays: number): string {
  switch (c) {
    case 'Conflito entre fontes': return 'Conflict between sources';
    case 'ILMT sem ambiente ativo': return 'In ILMT, not active';
    case 'Ambiente sem ILMT': return 'Active, missing from ILMT';
    case 'Duplicado no ILMT': return 'Duplicate in ILMT';
    case 'Scan antigo': return `Stale scan (>${staleDays} days)`;
    case 'Inativo - sem acao': return 'Inactive, no action';
    default: return c;
  }
}

export const CATEGORY_HELP: Record<Category, string> = {
  'Conflito entre fontes': 'One source says the machine is active and another says it is inactive',
  'ILMT sem ambiente ativo': 'Listed in ILMT, but not active in any source',
  'Ambiente sem ILMT': 'Active in the environment with no ILMT agent (completeness gap)',
  TLM_VM: 'VM without VM Manager data: its Server ID starts with TLM_VM',
  'Duplicado no ILMT': 'More than one ILMT record for the same hostname',
  'Scan antigo': 'Last successful scan is older than the threshold',
  'Inativo - sem acao': 'Not in ILMT and inactive in the environment',
  OK: 'No inconsistencies',
};

export const ACTION_DISPLAY: Record<Category, string> = {
  'Conflito entre fontes': "Confirm the machine's real status with the client",
  'ILMT sem ambiente ativo': 'Confirm it was decommissioned and remove the computer from ILMT',
  'Ambiente sem ILMT': 'Install the BigFix/ILMT agent (completeness gap)',
  TLM_VM: 'Register the VM Manager (vCenter) in ILMT to link the VM to its host',
  'Duplicado no ILMT': 'Remove the older duplicate record from ILMT',
  'Scan antigo': 'Investigate the failed software scan and run it again',
  'Inativo - sem acao': 'None',
  OK: 'None',
};

export const STATUS_DISPLAY: Record<EnvStatus, string> = {
  Ativo: 'Active',
  Inativo: 'Inactive',
  Conflito: 'Conflict',
  'Nao encontrado': 'Not found',
};

/** State of a machine in one source; null = not present in that file. */
export const stateDisplay = (s: SourceState | null): string => (s === 'Ativo' ? 'Active' : s === 'Inativo' ? 'Inactive' : 'Absent');

export const nf = new Intl.NumberFormat('en-US');
export const pct = (v: number, digits = 1) => v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
