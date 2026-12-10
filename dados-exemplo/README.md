# Dados de exemplo (fictícios)

Gerados por `scripts/gerar-dados-exemplo.ps1` (semente fixa, sempre gera os mesmos dados).
Data de referência: **29/10/2026** (fim do período do audit snapshot).

## Arquivos

| Pasta | Arquivo | Padrão |
|---|---|---|
| ilmt/audit_snapshot_20260731_20261029 | hardware_inventory.csv | Inventário de computadores do ILMT 9.2 (base da análise) |
| | pvu_sub_capacity.csv | Relatório PVU sub-capacity |
| | data_condition.csv | Condições de dados (scan desatualizado, TLM_VM etc.) |
| | audit_snapshot_summary.csv | Resumo do snapshot (versão, período, totais) |
| | audit_trail.csv | Trilha de auditoria |
| vcenter | vcenter_vinfo.csv | RVTools, aba vInfo |
| servicenow | cmdb_ci_server.csv | Tabela cmdb_ci_server |
| tanium | tanium_assets.csv | Exportação de ativos do Tanium |
| output-esperado | resultado_analise.csv | Uma linha por hostname, com categoria e ação |
| output-esperado | resumo_analise.csv | Indicadores do painel |

## Regras aplicadas

**Chave de cruzamento:** hostname padronizado (remove espaços e domínio, converte para maiúsculas).
- ILMT: `Computer Name` · vCenter: `VM` · ServiceNow: `name` · Tanium: `Computer Name`

**Máquina ativa em cada fonte**
- vCenter: `Powerstate = poweredOn`. Templates (`Template = True`) são ignorados.
- ServiceNow: `install_status = Installed` **e** `operational_status = Operational`
- Tanium: `Last Seen` nos últimos 30 dias

**Status no ambiente:** Ativo · Inativo · Conflito (uma fonte ativa e outra inativa) · Não encontrado

**Inconsistências** (a categoria principal segue esta ordem de prioridade)
1. Conflito entre fontes
2. ILMT sem ambiente ativo: no ILMT, mas inativa ou ausente em todas as fontes
3. Ambiente sem ILMT: ativa no ambiente, mas sem registro no ILMT (falha de totalidade)
4. TLM_VM: `Server ID` começa com `TLM_VM_` (VM sem dados do VM Manager)
5. Duplicado no ILMT: mais de um registro para o mesmo hostname
6. Scan antigo: último `Last Successful Full Scan` há mais de 90 dias
7. Inativo, sem ação: fora do ILMT e inativa no ambiente
8. OK

## Cenários embutidos

| Cenário | Qtd | Como foi simulado |
|---|---|---|
| OK | 174 | VMs no vcsa01 e servidores físicos (AIX/PowerVM e Dell) |
| TLM_VM | 15 | VMs do vcsa02, que não está registrado como VM Manager no ILMT |
| ILMT sem ambiente ativo | 14 | Desativadas: último contato há 100 a 400 dias; metade "Retired" na CMDB |
| Ambiente sem ILMT | 25 | Ativas no vCenter, CMDB ou Tanium, sem agente |
| Duplicado no ILMT | 6 | Segundo registro antigo com outro formato de nome (FQDN ou caixa diferente) |
| Scan antigo | 12 | Agente reportando, mas scan com sucesso há 95 a 300 dias |
| Conflito | 8 | Ligada no vCenter e "Retired" na CMDB, ou desligada no vCenter e ativa na CMDB |
| Inativo, sem ação | 6 | VMs desligadas, fora do ILMT |

Os nomes variam de propósito entre as fontes (maiúsculas e minúsculas, FQDN, espaço no final) para testar a padronização.
