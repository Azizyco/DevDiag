# Live sensor loop: one JSON line per second until the process is killed.
while ($true) {
  $p = Get-CimInstance Win32_PerfFormattedData_Counters_ProcessorInformation -Filter "Name='_Total'"
  $temps = @(Get-CimInstance Win32_PerfFormattedData_Counters_ThermalZoneInformation | ForEach-Object {
    $k = if ($_.HighPrecisionTemperature) { $_.HighPrecisionTemperature / 10 } else { $_.Temperature }
    $c = [math]::Round($k - 273.15, 1)
    if ($c -gt 1 -and $c -lt 125) { $c }
  })
  $st = Get-CimInstance -Namespace root\wmi BatteryStatus | Select-Object -First 1
  $mhz = $null
  if ($p -and $p.ProcessorFrequency) { $mhz = [math]::Round($p.ProcessorFrequency * $p.PercentProcessorPerformance / 100) }
  Emit-Line ([ordered]@{
    t       = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
    util    = $p.PercentProcessorUtility
    busy    = $(if ($p) { 100 - $p.PercentIdleTime } else { $null })
    perf    = $p.PercentProcessorPerformance
    baseMHz = $p.ProcessorFrequency
    mhz     = $mhz
    temps   = $temps
    ac      = $(if ($st) { [bool]$st.PowerOnline } else { $null })
    chargeRate    = $st.ChargeRate
    dischargeRate = $st.DischargeRate
  })
  Start-Sleep -Milliseconds 900
}
