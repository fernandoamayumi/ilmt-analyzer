<#
  Gera dados ficticios (dummy) para o sistema de analise de integridade e totalidade do ILMT.

  Saida (pasta dados-exemplo):
    ilmt\<audit snapshot>\    -> arquivos no padrao do audit snapshot do ILMT 9.2
    vcenter\                  -> exportacao de VMs (padrao RVTools vInfo)
    servicenow\               -> exportacao da tabela cmdb_ci_server
    tanium\                   -> exportacao de ativos do Tanium
    output-esperado\          -> resultado esperado da analise + resumo

  Uso:
    powershell -ExecutionPolicy Bypass -File scripts\gerar-dados-exemplo.ps1
#>
param(
  [string]$OutDir = (Join-Path (Split-Path $PSScriptRoot -Parent) 'dados-exemplo'),
  [int]$Seed = 42
)
$ErrorActionPreference = 'Stop'
$rng = New-Object System.Random $Seed
$inv = [Globalization.CultureInfo]::InvariantCulture

# ---------------- Parametros ----------------
$IlmtVersion      = '9.2.40.0'                       # exemplo: ajuste para a versao do cliente
$RefDate          = [datetime]'2026-10-29 23:00:00'  # fim do periodo do audit snapshot
$PeriodStart      = [datetime]'2026-07-31 00:00:00'
$GeneratedOn      = [datetime]'2026-10-30 08:15:00'
$Domain           = 'corp.cliente.local'
$StaleDays        = 90   # scan antigo: mais de 90 dias sem scan com sucesso
$TaniumActiveDays = 30   # Tanium: visto nos ultimos 30 dias = ativo

# ---------------- Utilitarios ----------------
function Rnd([int]$min, [int]$max) { $rng.Next($min, $max + 1) }
function Chance([double]$p) { $rng.NextDouble() -lt $p }
function Pick($arr) { $arr[$rng.Next(0, $arr.Count)] }
function Hex([int]$n) { -join (1..$n | ForEach-Object { '{0:x}' -f $rng.Next(0, 16) }) }
function NewUuid { '{0}-{1}-{2}-{3}-{4}' -f (Hex 8), (Hex 4), (Hex 4), (Hex 4), (Hex 12) }
function Fmt($d) { if ($null -eq $d) { '' } else { ([datetime]$d).ToString('yyyy-MM-dd HH:mm:ss', $inv) } }
function DaysAgo([int]$min, [int]$max) { $RefDate.AddDays(-(Rnd $min $max)).AddMinutes(-(Rnd 0 1439)) }
function ParseDate([string]$s) { [datetime]::ParseExact($s, 'yyyy-MM-dd HH:mm:ss', $inv) }
function WriteCsv($rows, [string]$path) {
  New-Item -ItemType Directory -Force (Split-Path $path) | Out-Null
  $rows | Export-Csv -Path $path -NoTypeInformation -Encoding UTF8
}

# ---------------- Infraestrutura ----------------
$VcFqdn = @{ vcsa01 = "vcsa01.$Domain"; vcsa02 = "vcsa02.$Domain" }

function NewHost($name, $vc, $cluster, $dc, $type, $cores, $sockets, $brand, $model, $pvu, $id) {
  [pscustomobject]@{
    Name = $name; Fqdn = ("$name.$Domain").ToLower(); Vc = $vc; Cluster = $cluster; Datacenter = $dc
    Type = $type; Cores = $cores; Sockets = $sockets; Brand = $brand; Model = $model; Pvu = $pvu; Id = $id
  }
}
$hostsVc1 = @()
foreach ($i in 1..6) { $hostsVc1 += NewHost ('esxp{0:00}' -f $i) 'vcsa01' 'CL-PROD-01' 'DC-SP' 'VMware ESXi' 32 2 'Intel Xeon' 'Intel Xeon Gold 6338' 70 (NewUuid) }
foreach ($i in 1..3) { $hostsVc1 += NewHost ('esxh{0:00}' -f $i) 'vcsa01' 'CL-HML-01' 'DC-SP' 'VMware ESXi' 24 2 'Intel Xeon' 'Intel Xeon Silver 4314' 70 (NewUuid) }
$hostsVc2 = @()
foreach ($i in 1..3) { $hostsVc2 += NewHost ('esxd{0:00}' -f $i) 'vcsa02' 'CL-DMZ-01' 'DC-DMZ' 'VMware ESXi' 24 2 'Intel Xeon' 'Intel Xeon Silver 4314' 70 (NewUuid) }
$powerHosts = @()
foreach ($i in 1..2) {
  $serial = '78' + (Hex 5).ToUpper()
  $h = NewHost ('p9-{0:00}' -f $i) '' 'POWER-PROD' 'DC-SP' 'IBM PowerVM' 20 2 'IBM POWER9' 'POWER9 9009-42A' 70 "IBM 9009-42A $serial"
  $h | Add-Member Serial $serial
  $powerHosts += $h
}

$vmRoles = @(
  @{ P = 'SRVWAS'; Prod = 'WAS';    OS = @('Red Hat Enterprise Linux 8.10', 'Red Hat Enterprise Linux 9.4') },
  @{ P = 'SRVDB2'; Prod = 'DB2';    OS = @('Red Hat Enterprise Linux 9.4', 'SUSE Linux Enterprise Server 15 SP5') },
  @{ P = 'SRVMQ';  Prod = 'MQ';     OS = @('Red Hat Enterprise Linux 8.10') },
  @{ P = 'SRVAPP'; Prod = '';       OS = @('Windows Server 2019 Standard', 'Windows Server 2022 Datacenter', 'Red Hat Enterprise Linux 9.4') },
  @{ P = 'SRVWEB'; Prod = '';       OS = @('Windows Server 2022 Standard', 'Red Hat Enterprise Linux 9.4') },
  @{ P = 'SRVCOG'; Prod = 'COGNOS'; OS = @('Windows Server 2022 Datacenter') }
)
$physRoles = @(
  @{ P = 'AIXDB2'; Prod = 'DB2'; OS = @('AIX 7.3 TL2');                Plat = 'Power' },
  @{ P = 'AIXWAS'; Prod = 'WAS'; OS = @('AIX 7.2 TL5', 'AIX 7.3 TL2'); Plat = 'Power' },
  @{ P = 'SRVPHY'; Prod = '';    OS = @('Windows Server 2019 Datacenter'); Plat = 'x86' }
)
$products = @{
  WAS    = @{ Name = 'IBM WebSphere Application Server Network Deployment'; Rel = '9.0.5' }
  DB2    = @{ Name = 'IBM Db2 Advanced Edition'; Rel = '11.5.9' }
  MQ     = @{ Name = 'IBM MQ'; Rel = '9.3.0' }
  COGNOS = @{ Name = 'IBM Cognos Analytics'; Rel = '12.0.3' }
}

# ---------------- Maquinas e cenarios ----------------
$counters = @{}
function NewName($prefix) {
  if (-not $counters.ContainsKey($prefix)) { $counters[$prefix] = 0 }
  $counters[$prefix]++
  '{0}{1:000}' -f $prefix, $counters[$prefix]
}
$script:ipN = 0
$machines = New-Object System.Collections.ArrayList

function NewMachine([string]$scenario, [string]$kind, [string]$vc) {
  $script:ipN++
  $ip = '10.20.{0}.{1}' -f (10 + [math]::Floor($script:ipN / 200)), (20 + ($script:ipN % 200))
  if ($kind -eq 'VM') {
    $role = Pick $vmRoles
    $h = if ($vc -eq 'vcsa02') { Pick $hostsVc2 } else { Pick $hostsVc1 }
    $serial = 'VMware-42 ' + ((1..7 | ForEach-Object { Hex 2 }) -join ' ')
    $cores = Pick @(2, 4, 4, 8, 8, 16)
  } else {
    $role = Pick $physRoles
    if ($role.Plat -eq 'Power') {
      $h = Pick $powerHosts; $serial = $h.Serial; $cores = Pick @(2, 4, 6, 8)
    } else {
      $serial = (-join (1..7 | ForEach-Object { Pick ([char[]]'BCDFGHJKLMNPQRSTVWXYZ0123456789') }))
      $h = NewHost "phy-$serial" '' '' 'DC-SP' 'Physical' 32 2 'Intel Xeon' 'Intel Xeon Gold 6338' 70 "DELL-$serial"
      $cores = 32
    }
  }
  [pscustomobject]@{
    Name = (NewName $role.P); Kind = $kind; Scenario = $scenario; OS = (Pick $role.OS); Prod = $role.Prod
    Ip = $ip; Serial = $serial; Uuid = ('42' + (NewUuid).Substring(2)); Cores = $cores; Host = $h
    Ilmt = (New-Object System.Collections.ArrayList); VcState = $null; Sn = $null; TanSeen = $null; Dup = $false
  }
}
function AddMachines([string]$scenario, [int]$count, [string]$kind, [string]$vc = 'vcsa01') {
  for ($i = 0; $i -lt $count; $i++) { [void]$machines.Add((NewMachine $scenario $kind $vc)) }
}

AddMachines 'OK' 150 'VM'
AddMachines 'OK' 30 'PHYS'
AddMachines 'TLM_VM' 15 'VM' 'vcsa02'      # vcsa02 nao esta registrado como VM Manager no ILMT
AddMachines 'DECOM' 10 'VM'
AddMachines 'DECOM' 4 'PHYS'
AddMachines 'NOAGENT' 12 'VM' 'vcsa01'
AddMachines 'NOAGENT' 8 'VM' 'vcsa02'
AddMachines 'NOAGENT' 5 'PHYS'
AddMachines 'STALE' 12 'VM'
AddMachines 'CONFLICT' 8 'VM'
AddMachines 'INACTIVE' 6 'VM'

# ---------------- Registros ILMT ----------------
$script:cid = 1600000
$ilmtAll = New-Object System.Collections.ArrayList

function IlmtName($n) {
  $p = $rng.NextDouble()
  if ($p -lt 0.7) { $n } elseif ($p -lt 0.9) { $n.ToLower() } else { "$($n.ToLower()).$Domain" }
}
function AddIlmt($m, [datetime]$seen, [datetime]$scan, [datetime]$attempt, [bool]$tlm, [string]$name) {
  $h = $m.Host
  $script:cid += (Rnd 7 4999)
  if (-not $name) { $name = IlmtName $m.Name }
  if ($tlm) {
    $sid = 'TLM_VM_' + $m.Uuid.Replace('-', '').Substring(0, 16).ToUpper()
    $sName = $sid; $sType = 'Unknown'; $cluster = ''; $vmMgr = ''; $sCores = $m.Cores; $sSockets = ''
  } else {
    $sid = $h.Id; $sName = $h.Fqdn; $sType = $h.Type; $cluster = $h.Cluster; $sCores = $h.Cores; $sSockets = $h.Sockets
    $vmMgr = if ($h.Vc) { $VcFqdn[$h.Vc] } else { '' }
  }
  $group = switch -Wildcard ($h.Cluster) { 'CL-HML*' { 'Homologacao' } 'CL-DMZ*' { 'DMZ' } default { 'Producao' } }
  $rec = [pscustomobject]@{
    'Computer Name'             = $name
    'Computer ID'               = $script:cid
    'Computer Group'            = $group
    'DNS Name'                  = ("$($m.Name).$Domain").ToLower()
    'IP Address'                = $m.Ip
    'Operating System'          = $m.OS
    'Agent Version'             = (Pick @('11.0.2.70', '11.0.3.82', '11.0.3.82', '10.0.10.46'))
    'Last Seen'                 = (Fmt $seen)
    'Last Scan Attempt'         = (Fmt $attempt)
    'Last Successful Full Scan' = (Fmt $scan)
    'Server ID'                 = $sid
    'Server Name'               = $sName
    'Server Type'               = $sType
    'Cluster Name'              = $cluster
    'VM Manager'                = $vmMgr
    'Processor Brand'           = $h.Brand
    'Processor Model'           = $h.Model
    'PVU per Core'              = $h.Pvu
    'Partition Cores'           = $m.Cores
    'Server Cores'              = $sCores
    'Server Sockets'            = $sSockets
  }
  [void]$m.Ilmt.Add($rec)
  [void]$ilmtAll.Add([pscustomobject]@{ Row = $rec; M = $m })
}

foreach ($m in $machines) {
  $isVm = $m.Kind -eq 'VM'
  switch ($m.Scenario) {
    'OK' {
      $scan = DaysAgo 1 7
      AddIlmt $m (DaysAgo 0 1) $scan $scan $false
      if ($isVm) { $m.VcState = 'poweredOn'; if (Chance 0.9) { $m.Sn = 'Active' } }
      else { $m.Sn = 'Active' }
      if (Chance 0.8) { $m.TanSeen = DaysAgo 0 3 }
    }
    'TLM_VM' {
      $scan = DaysAgo 1 7
      AddIlmt $m (DaysAgo 0 1) $scan $scan $true
      $m.VcState = 'poweredOn'
      if (Chance 0.9) { $m.Sn = 'Active' }
      if (Chance 0.8) { $m.TanSeen = DaysAgo 0 3 }
    }
    'DECOM' {
      $seen = DaysAgo 100 400
      $scan = $seen.AddDays(-(Rnd 0 10))
      AddIlmt $m $seen $scan $scan $false
      if (Chance 0.5) { $m.Sn = 'Retired' }
    }
    'NOAGENT' {
      if ($isVm) { $m.VcState = 'poweredOn'; if (Chance 0.8) { $m.Sn = 'Active' }; if (Chance 0.6) { $m.TanSeen = DaysAgo 0 3 } }
      else { $m.Sn = 'Active'; if (Chance 0.7) { $m.TanSeen = DaysAgo 0 3 } }
    }
    'STALE' {
      AddIlmt $m (DaysAgo 0 3) (DaysAgo 95 300) (DaysAgo 1 5) $false   # agente vivo, scan falhando
      $m.VcState = 'poweredOn'; $m.Sn = 'Active'
      if (Chance 0.7) { $m.TanSeen = DaysAgo 0 3 }
    }
    'CONFLICT' {
      $scan = DaysAgo 1 7
      AddIlmt $m (DaysAgo 0 1) $scan $scan $false
      if (Chance 0.5) { $m.VcState = 'poweredOn'; $m.Sn = 'Retired' }        # ligada no vCenter, baixada na CMDB
      else { $m.VcState = 'poweredOff'; $m.Sn = 'Active' }                    # desligada no vCenter, ativa na CMDB
    }
    'INACTIVE' { $m.VcState = 'poweredOff' }
  }
}

# Duplicados: 6 VMs OK ganham um segundo registro antigo no ILMT, com outro formato de nome
$okVms = @($machines | Where-Object { $_.Scenario -eq 'OK' -and $_.Kind -eq 'VM' } | Sort-Object { $rng.Next() } | Select-Object -First 6)
foreach ($m in $okVms) {
  $m.Dup = $true
  $first = $m.Ilmt[0].'Computer Name'
  $alt = if ($first -cmatch '^[A-Z0-9]+$') { "$($m.Name.ToLower()).$Domain" } else { $m.Name }
  $seen = DaysAgo 60 200
  AddIlmt $m $seen $seen.AddDays(-(Rnd 0 5)) $seen $false $alt
}

# ---------------- Fontes do ambiente ativo ----------------
# vCenter (RVTools vInfo)
$vcRows = New-Object System.Collections.ArrayList
function VcRow($name, $state, $template, $m, $h) {
  $on = $state -eq 'poweredOn'
  [pscustomobject]@{
    'VM'                                     = $name
    'Powerstate'                             = $state
    'Template'                               = $template
    'DNS Name'                               = $(if ($on -and $m) { ("$($m.Name).$Domain").ToLower() } else { '' })
    'Primary IP Address'                     = $(if ($on -and $m) { $m.Ip } else { '' })
    'CPUs'                                   = $(if ($m) { $m.Cores } else { 2 })
    'Memory'                                 = $(if ($m) { $m.Cores * 4096 } else { 4096 })
    'OS according to the configuration file' = $(if ($m) { $m.OS } else { 'Red Hat Enterprise Linux 9 (64-bit)' })
    'OS according to the VMware Tools'       = $(if ($on -and $m) { $m.OS } else { '' })
    'Host'                                   = $h.Fqdn
    'Cluster'                                = $h.Cluster
    'Datacenter'                             = $h.Datacenter
    'VM ID'                                  = ('vm-{0}' -f (Rnd 1000 99999))
    'VM UUID'                                = $(if ($m) { $m.Uuid } else { '42' + (NewUuid).Substring(2) })
    'VI SDK Server'                          = $VcFqdn[$h.Vc]
  }
}
foreach ($m in $machines | Where-Object { $_.VcState }) {
  $vmName = if (Chance 0.6) { $m.Name } else { $m.Name.ToLower() }
  [void]$vcRows.Add((VcRow $vmName $m.VcState 'False' $m $m.Host))
}
foreach ($t in @('TPL-RHEL9-01', 'TPL-RHEL8-01', 'TPL-WIN2022-01', 'TPL-WIN2019-01')) {
  [void]$vcRows.Add((VcRow $t 'poweredOff' 'True' $null (Pick $hostsVc1)))
}

# ServiceNow (cmdb_ci_server)
$snRows = New-Object System.Collections.ArrayList
foreach ($m in $machines | Where-Object { $_.Sn }) {
  $p = $rng.NextDouble()
  $snName = if ($p -lt 0.8) { $m.Name } elseif ($p -lt 0.9) { "$($m.Name) " } else { $m.Name.ToLower() }
  $class = if ($m.OS -like 'Windows*') { 'cmdb_ci_win_server' } elseif ($m.OS -like 'AIX*') { 'cmdb_ci_aix_server' } else { 'cmdb_ci_linux_server' }
  $active = $m.Sn -eq 'Active'
  [void]$snRows.Add([pscustomobject]@{
    'sys_id'             = (Hex 32)
    'name'               = $snName
    'fqdn'               = ("$($m.Name).$Domain").ToLower()
    'ip_address'         = $m.Ip
    'sys_class_name'     = $class
    'os'                 = $m.OS
    'serial_number'      = $m.Serial
    'virtual'            = $(if ($m.Kind -eq 'VM') { 'true' } else { 'false' })
    'install_status'     = $(if ($active) { 'Installed' } else { 'Retired' })
    'operational_status' = $(if ($active) { 'Operational' } else { 'Retired' })
    'discovery_source'   = (Pick @('ServiceNow', 'ServiceNow', 'Manual Entry'))
    'last_discovered'    = $(if ($active) { Fmt (DaysAgo 0 10) } else { Fmt (DaysAgo 150 400) })
    'support_group'      = $(switch ($class) { 'cmdb_ci_win_server' { 'Infra Windows' } 'cmdb_ci_aix_server' { 'Infra AIX' } default { 'Infra Linux' } })
  })
}

# Tanium
$tanRows = New-Object System.Collections.ArrayList
foreach ($m in $machines | Where-Object { $_.TanSeen }) {
  $isVm = $m.Kind -eq 'VM'
  $isAix = $m.OS -like 'AIX*'
  [void]$tanRows.Add([pscustomobject]@{
    'Computer Name'         = $(if (Chance 0.8) { ("$($m.Name).$Domain").ToLower() } else { $m.Name })
    'Computer ID'           = (Rnd 100000000 2000000000)
    'Operating System'      = $m.OS
    'IP Address'            = $m.Ip
    'Is Virtual'            = $(if ($isVm) { 'Yes' } else { 'No' })
    'Manufacturer'          = $(if ($isVm) { 'VMware, Inc.' } elseif ($isAix) { 'IBM' } else { 'Dell Inc.' })
    'Model'                 = $(if ($isVm) { 'VMware Virtual Platform' } elseif ($isAix) { '9009-42A' } else { 'PowerEdge R750' })
    'Serial Number'         = $m.Serial
    'Tanium Client Version' = (Pick @('7.6.2.1210', '7.6.2.1210', '7.4.10.1075'))
    'Last Seen'             = (Fmt $m.TanSeen)
  })
}

# ---------------- Arquivos do audit snapshot ILMT ----------------
$snapDir = Join-Path $OutDir ('ilmt\audit_snapshot_{0}_{1}' -f $PeriodStart.ToString('yyyyMMdd'), $RefDate.ToString('yyyyMMdd'))
$ilmtRows = @($ilmtAll | ForEach-Object { $_.Row } | Sort-Object 'Computer Name')
WriteCsv $ilmtRows (Join-Path $snapDir 'hardware_inventory.csv')

# PVU sub-capacity
$pvuRows = New-Object System.Collections.ArrayList
foreach ($key in $products.Keys | Sort-Object) {
  $recs = @($ilmtAll | Where-Object { $_.M.Prod -eq $key })
  foreach ($g in $recs | Group-Object { $_.Row.'Server ID' }) {
    $r0 = $g.Group[0].Row
    $partSum = ($g.Group | ForEach-Object { [int]$_.Row.'Partition Cores' } | Measure-Object -Sum).Sum
    $sCores = [int]$r0.'Server Cores'
    $pvu = [int]$r0.'PVU per Core'
    [void]$pvuRows.Add([pscustomobject]@{
      'Product Name'        = $products[$key].Name
      'Product Release'     = $products[$key].Rel
      'Metric'              = 'PROCESSOR VALUE UNIT (PVU)'
      'Server ID'           = $r0.'Server ID'
      'Server Name'         = $r0.'Server Name'
      'Server Type'         = $r0.'Server Type'
      'Server Cores'        = $sCores
      'PVU per Core'        = $pvu
      'Number of Computers' = $g.Count
      'Sub-capacity PVU'    = ([math]::Min($partSum, $sCores) * $pvu)
      'Full Capacity PVU'   = ($sCores * $pvu)
      'Peak Date'           = (Fmt (DaysAgo 1 85))
    })
  }
}
WriteCsv $pvuRows (Join-Path $snapDir 'pvu_sub_capacity.csv')

# Data conditions
$scanOld30 = @($ilmtRows | Where-Object { ($RefDate - (ParseDate $_.'Last Successful Full Scan')).TotalDays -gt 30 }).Count
$seenOld30 = @($ilmtRows | Where-Object { ($RefDate - (ParseDate $_.'Last Seen')).TotalDays -gt 30 }).Count
$tlmCount  = @($ilmtRows | Where-Object { $_.'Server ID' -like 'TLM_VM*' }).Count
$oldAgents = @($ilmtRows | Where-Object { $_.'Agent Version' -like '10.*' }).Count
$dcRows = @(
  [pscustomobject]@{ 'Data Condition' = 'Software scan is out of date (more than 30 days)'; 'Number of Computers' = $scanOld30; 'Status' = $(if ($scanOld30) { 'Warning' } else { 'OK' }) }
  [pscustomobject]@{ 'Data Condition' = 'Computers not reporting (more than 30 days)'; 'Number of Computers' = $seenOld30; 'Status' = $(if ($seenOld30) { 'Warning' } else { 'OK' }) }
  [pscustomobject]@{ 'Data Condition' = 'Virtual machines without VM manager data (TLM_VM)'; 'Number of Computers' = $tlmCount; 'Status' = $(if ($tlmCount) { 'Warning' } else { 'OK' }) }
  [pscustomobject]@{ 'Data Condition' = 'VM managers with connection problems'; 'Number of Computers' = 0; 'Status' = 'OK' }
  [pscustomobject]@{ 'Data Condition' = 'Computers with outdated agent version (10.x)'; 'Number of Computers' = $oldAgents; 'Status' = $(if ($oldAgents) { 'Warning' } else { 'OK' }) }
)
WriteCsv $dcRows (Join-Path $snapDir 'data_condition.csv')

# Summary
$sumRows = @(
  [pscustomobject]@{ Property = 'Snapshot Type'; Value = 'Audit snapshot' }
  [pscustomobject]@{ Property = 'License Metric Tool Version'; Value = $IlmtVersion }
  [pscustomobject]@{ Property = 'Server Host Name'; Value = "ilmt01.$Domain" }
  [pscustomobject]@{ Property = 'Generated On'; Value = (Fmt $GeneratedOn) }
  [pscustomobject]@{ Property = 'Report Period Start'; Value = (Fmt $PeriodStart) }
  [pscustomobject]@{ Property = 'Report Period End'; Value = (Fmt $RefDate) }
  [pscustomobject]@{ Property = 'Time Zone'; Value = 'America/Sao_Paulo' }
  [pscustomobject]@{ Property = 'Number of Computers'; Value = $ilmtRows.Count }
  [pscustomobject]@{ Property = 'Number of PVU Products'; Value = $products.Count }
  [pscustomobject]@{ Property = 'Data Conditions with Warnings'; Value = @($dcRows | Where-Object { $_.Status -eq 'Warning' }).Count }
  [pscustomobject]@{ Property = 'Note'; Value = 'Dados ficticios gerados para teste' }
)
WriteCsv $sumRows (Join-Path $snapDir 'audit_snapshot_summary.csv')

# Audit trail
$atRows = @(
  [pscustomobject]@{ 'Date' = (Fmt $PeriodStart.AddDays(2)); 'User' = 'admin.ilmt'; 'Action' = 'VM Manager added'; 'Details' = "vcsa01.$Domain" }
  [pscustomobject]@{ 'Date' = (Fmt $PeriodStart.AddDays(15)); 'User' = 'admin.ilmt'; 'Action' = 'Software classification changed'; 'Details' = 'IBM Db2 Advanced Edition 11.5.9 bundled' }
  [pscustomobject]@{ 'Date' = (Fmt $PeriodStart.AddDays(40)); 'User' = 'admin.ilmt'; 'Action' = 'Catalog imported'; 'Details' = 'Software catalog 10.0.18.0' }
  [pscustomobject]@{ 'Date' = (Fmt $PeriodStart.AddDays(70)); 'User' = 'admin.ilmt'; 'Action' = 'Computers decommissioned'; 'Details' = '0 computers' }
  [pscustomobject]@{ 'Date' = (Fmt $GeneratedOn); 'User' = 'admin.ilmt'; 'Action' = 'Audit snapshot generated'; 'Details' = 'Period ' + $PeriodStart.ToString('yyyy-MM-dd') + ' to ' + $RefDate.ToString('yyyy-MM-dd') }
)
WriteCsv $atRows (Join-Path $snapDir 'audit_trail.csv')

WriteCsv $vcRows (Join-Path $OutDir 'vcenter\vcenter_vinfo.csv')
WriteCsv $snRows (Join-Path $OutDir 'servicenow\cmdb_ci_server.csv')
WriteCsv $tanRows (Join-Path $OutDir 'tanium\tanium_assets.csv')

# ---------------- Output esperado (regras da analise) ----------------
function Norm([string]$s) {
  if ([string]::IsNullOrWhiteSpace($s)) { return '' }
  ($s.Trim() -split '\.')[0].Trim().ToUpper()
}
$idx = @{}
function Entry([string]$k) {
  if (-not $idx.ContainsKey($k)) { $idx[$k] = [pscustomobject]@{ Ilmt = (New-Object System.Collections.ArrayList); Vc = $null; Sn = $null; Tan = $null } }
  $idx[$k]
}
function Merge($old, $new) { if ($old -eq 'Ativo' -or $new -eq 'Ativo') { 'Ativo' } else { $new } }

foreach ($r in $ilmtRows) { [void](Entry (Norm $r.'Computer Name')).Ilmt.Add($r) }
foreach ($r in $vcRows | Where-Object { $_.Template -ne 'True' }) {
  $e = Entry (Norm $r.VM); $e.Vc = Merge $e.Vc $(if ($r.Powerstate -eq 'poweredOn') { 'Ativo' } else { 'Inativo' })
}
foreach ($r in $snRows) {
  $e = Entry (Norm $r.name); $e.Sn = Merge $e.Sn $(if ($r.install_status -eq 'Installed' -and $r.operational_status -eq 'Operational') { 'Ativo' } else { 'Inativo' })
}
foreach ($r in $tanRows) {
  $e = Entry (Norm $r.'Computer Name'); $e.Tan = Merge $e.Tan $(if (($RefDate - (ParseDate $r.'Last Seen')).TotalDays -le $TaniumActiveDays) { 'Ativo' } else { 'Inativo' })
}

$priority = @('Conflito entre fontes', 'ILMT sem ambiente ativo', 'Ambiente sem ILMT', 'TLM_VM', 'Duplicado no ILMT', "Scan antigo (>$StaleDays dias)", 'Inativo - sem acao', 'OK')
$actions = @{
  'Conflito entre fontes'        = 'Validar com o cliente o status real da maquina'
  'ILMT sem ambiente ativo'      = 'Confirmar desativacao e decomissionar o computador no ILMT'
  'Ambiente sem ILMT'            = 'Instalar o agente BigFix/ILMT (falha de totalidade)'
  'TLM_VM'                       = 'Registrar o VM Manager (vCenter) no ILMT para associar a VM ao host'
  'Duplicado no ILMT'            = 'Remover o registro duplicado mais antigo no ILMT'
  "Scan antigo (>$StaleDays dias)" = 'Investigar falha do scan de software e reexecutar'
  'Inativo - sem acao'           = 'Nenhuma'
  'OK'                           = 'Nenhuma'
}
$out = New-Object System.Collections.ArrayList
foreach ($k in $idx.Keys) {
  $e = $idx[$k]
  $states = @(@($e.Vc, $e.Sn, $e.Tan) | Where-Object { $_ })
  $hasA = $states -contains 'Ativo'; $hasI = $states -contains 'Inativo'
  $status = if ($states.Count -eq 0) { 'Nao encontrado' } elseif ($hasA -and $hasI) { 'Conflito' } elseif ($hasA) { 'Ativo' } else { 'Inativo' }
  $inIlmt = $e.Ilmt.Count -gt 0
  $latest = $null; $days = ''
  if ($inIlmt) {
    $latest = $e.Ilmt | Sort-Object { ParseDate $_.'Last Successful Full Scan' } -Descending | Select-Object -First 1
    $days = [int][math]::Floor(($RefDate - (ParseDate $latest.'Last Successful Full Scan')).TotalDays)
  }
  $flags = @()
  if ($status -eq 'Conflito') { $flags += 'Conflito entre fontes' }
  if ($inIlmt -and ($status -eq 'Inativo' -or $status -eq 'Nao encontrado')) { $flags += 'ILMT sem ambiente ativo' }
  if (-not $inIlmt -and $status -eq 'Ativo') { $flags += 'Ambiente sem ILMT' }
  if (@($e.Ilmt | Where-Object { $_.'Server ID' -like 'TLM_VM*' }).Count) { $flags += 'TLM_VM' }
  if ($e.Ilmt.Count -gt 1) { $flags += 'Duplicado no ILMT' }
  if ($inIlmt -and $days -gt $StaleDays) { $flags += "Scan antigo (>$StaleDays dias)" }
  $cat = if ($flags.Count) { $flags[0] } elseif (-not $inIlmt) { 'Inativo - sem acao' } else { 'OK' }
  $srt = $e.Ilmt | Sort-Object { ParseDate $_.'Last Successful Full Scan' } -Descending
  [void]$out.Add([pscustomobject]@{
    'Hostname'           = $k
    'Categoria'          = $cat
    'Inconsistencias'    = ($flags -join '; ')
    'No_ILMT'            = $(if ($inIlmt) { 'Sim' } else { 'Nao' })
    'Qtd_Registros_ILMT' = $e.Ilmt.Count
    'ILMT_Computer_Name' = (@($srt | ForEach-Object { $_.'Computer Name' }) -join ' | ')
    'ILMT_Computer_ID'   = (@($srt | ForEach-Object { $_.'Computer ID' }) -join ' | ')
    'ILMT_Server_ID'     = $(if ($latest) { $latest.'Server ID' } else { '' })
    'ILMT_Ultimo_Scan'   = $(if ($latest) { $latest.'Last Successful Full Scan' } else { '' })
    'Dias_Sem_Scan'      = $days
    'vCenter'            = $(if ($e.Vc) { $e.Vc } else { 'Ausente' })
    'ServiceNow'         = $(if ($e.Sn) { $e.Sn } else { 'Ausente' })
    'Tanium'             = $(if ($e.Tan) { $e.Tan } else { 'Ausente' })
    'Status_Ambiente'    = $status
    'Acao_Recomendada'   = $actions[$cat]
  })
}
$out = @($out | Sort-Object @{ e = { [array]::IndexOf($priority, $_.Categoria) } }, Hostname)
WriteCsv $out (Join-Path $OutDir 'output-esperado\resultado_analise.csv')

# Resumo
$active = @($out | Where-Object { $_.Status_Ambiente -eq 'Ativo' })
$covered = @($active | Where-Object { $_.No_ILMT -eq 'Sim' })
$res = New-Object System.Collections.ArrayList
function AddRes($grp, $ind, $val) { [void]$res.Add([pscustomobject]@{ Grupo = $grp; Indicador = $ind; Valor = $val }) }
AddRes 'Geral' 'Registros no ILMT (hardware_inventory)' $ilmtRows.Count
AddRes 'Geral' 'Hostnames unicos no ILMT' @($out | Where-Object { $_.No_ILMT -eq 'Sim' }).Count
AddRes 'Geral' 'Maquinas ativas no ambiente' $active.Count
AddRes 'Geral' 'Maquinas ativas cobertas pelo ILMT' $covered.Count
AddRes 'Geral' 'Cobertura do ILMT (%)' ([math]::Round(100 * $covered.Count / [math]::Max(1, $active.Count), 1).ToString($inv))
foreach ($src in 'vCenter', 'ServiceNow', 'Tanium') {
  $a = @($out | Where-Object { $_.$src -eq 'Ativo' })
  AddRes "Fonte: $src" 'Maquinas ativas na fonte' $a.Count
  AddRes "Fonte: $src" 'Encontradas no ILMT' @($a | Where-Object { $_.No_ILMT -eq 'Sim' }).Count
}
foreach ($c in $priority) { AddRes 'Categoria principal' $c @($out | Where-Object { $_.Categoria -eq $c }).Count }
foreach ($c in $priority[0..5]) { AddRes 'Inconsistencia (total, pode repetir)' $c @($out | Where-Object { ($_.Inconsistencias -split '; ') -contains $c }).Count }
WriteCsv $res (Join-Path $OutDir 'output-esperado\resumo_analise.csv')

# ---------------- Conferencia: cenario gerado x categoria calculada ----------------
$scen = @{}
foreach ($m in $machines) { $scen[$m.Name] = $(if ($m.Dup) { 'OK+DUP' } else { $m.Scenario }) }
Write-Host "`nArquivos gerados em: $OutDir`n"
Write-Host ("ILMT: {0} | vCenter: {1} | ServiceNow: {2} | Tanium: {3} | Output: {4} linhas`n" -f $ilmtRows.Count, $vcRows.Count, $snRows.Count, $tanRows.Count, $out.Count)
$out | ForEach-Object { [pscustomobject]@{ Cenario = $scen[$_.Hostname]; Categoria = $_.Categoria } } |
  Group-Object Cenario, Categoria | Sort-Object Name | Format-Table Count, Name -AutoSize
