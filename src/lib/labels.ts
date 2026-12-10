import type { Category } from './engine/analyze';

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
    case 'ILMT sem ambiente ativo': return 'No ILMT, fora do ambiente';
    case 'Ambiente sem ILMT': return 'No ambiente, sem ILMT';
    case 'Scan antigo': return `Scan antigo (>${staleDays} dias)`;
    case 'Inativo - sem acao': return 'Inativo, sem ação';
    default: return c;
  }
}

export const CATEGORY_HELP: Record<Category, string> = {
  'Conflito entre fontes': 'Uma fonte diz que a máquina está ativa e outra que está inativa',
  'ILMT sem ambiente ativo': 'Está no ILMT, mas não está ativa em nenhuma fonte',
  'Ambiente sem ILMT': 'Ativa no ambiente, sem agente no ILMT (falha de totalidade)',
  TLM_VM: 'VM sem dados do VM Manager: o Server ID começa com TLM_VM',
  'Duplicado no ILMT': 'Mais de um registro no ILMT para o mesmo hostname',
  'Scan antigo': 'Último scan com sucesso além do limite',
  'Inativo - sem acao': 'Fora do ILMT e inativa no ambiente',
  OK: 'Sem inconsistências',
};

/** Ação recomendada com acentos, para a tela (o arquivo exportado segue o output esperado). */
export const ACTION_DISPLAY: Record<Category, string> = {
  'Conflito entre fontes': 'Validar com o cliente o status real da máquina',
  'ILMT sem ambiente ativo': 'Confirmar a desativação e decomissionar o computador no ILMT',
  'Ambiente sem ILMT': 'Instalar o agente BigFix/ILMT (falha de totalidade)',
  TLM_VM: 'Registrar o VM Manager (vCenter) no ILMT para associar a VM ao host',
  'Duplicado no ILMT': 'Remover o registro duplicado mais antigo no ILMT',
  'Scan antigo': 'Investigar a falha do scan de software e reexecutar',
  'Inativo - sem acao': 'Nenhuma',
  OK: 'Nenhuma',
};

export const STATUS_DISPLAY: Record<string, string> = {
  Ativo: 'Ativo',
  Inativo: 'Inativo',
  Conflito: 'Conflito',
  'Nao encontrado': 'Não encontrado',
};

export const nf = new Intl.NumberFormat('pt-BR');
