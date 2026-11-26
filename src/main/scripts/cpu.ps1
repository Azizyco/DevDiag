$procs = @(Get-CimInstance Win32_Processor)
$p = $procs | Select-Object -First 1
$perf = Get-CimInstance Win32_PerfFormattedData_Counters_ProcessorInformation -Filter "Name='_Total'"

$temps = @(Get-CimInstance Win32_PerfFormattedData_Counters_ThermalZoneInformation | ForEach-Object {
  $k = if ($_.HighPrecisionTemperature) { $_.HighPrecisionTemperature / 10 } else { $_.Temperature }
  $c = [math]::Round($k - 273.15, 1)
  if ($c -gt 1 -and $c -lt 125) { [ordered]@{ zone = "$($_.Name)"; c = $c } }
})

$actual = $null
if ($perf -and $perf.ProcessorFrequency) {
  $actual = [math]::Round($perf.ProcessorFrequency * $perf.PercentProcessorPerformance / 100)
}

Emit-Json ([ordered]@{
  name           = ("$($p.Name)" -replace '\s+', ' ').Trim()
  manufacturer   = "$($p.Manufacturer)"
  sockets        = $procs.Count
  cores          = ($procs | Measure-Object NumberOfCores -Sum).Sum
  threads        = ($procs | Measure-Object NumberOfLogicalProcessors -Sum).Sum
  maxClockMHz    = $p.MaxClockSpeed
  baseClockMHz   = $perf.ProcessorFrequency
  currentMHz     = $actual
  l2KB           = $p.L2CacheSize
  l3KB           = $p.L3CacheSize
  loadPct        = $p.LoadPercentage
  virtualization = $p.VirtualizationFirmwareEnabled
  socket         = "$($p.SocketDesignation)"
  caption        = "$($p.Caption)"
  temps          = $temps
})
