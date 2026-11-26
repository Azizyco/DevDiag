$wb = @(Get-CimInstance Win32_Battery)
$result = [ordered]@{ present = ($wb.Count -gt 0); batteries = @(); live = $null }

if ($wb.Count -gt 0) {
  $tmp = Join-Path $env:TEMP ("ckl_br_" + [guid]::NewGuid().ToString('N') + ".xml")
  powercfg /batteryreport /xml /output "$tmp" | Out-Null
  if (Test-Path $tmp) {
    try {
      [xml]$x = Get-Content $tmp -Raw
      $result.batteries = @($x.BatteryReport.Batteries.Battery | ForEach-Object {
        [ordered]@{
          id           = "$($_.Id)".Trim()
          manufacturer = "$($_.Manufacturer)".Trim()
          serial       = "$($_.SerialNumber)".Trim()
          chemistry    = "$($_.Chemistry)".Trim()
          designmWh    = [int64]$_.DesignCapacity
          fullmWh      = [int64]$_.FullChargeCapacity
          cycles       = $(if ("$($_.CycleCount)" -ne '') { [int64]$_.CycleCount } else { $null })
        }
      })
    } catch {}
    Remove-Item $tmp -Force
  }

  # Fallback: root\wmi classes (may need admin)
  if ($result.batteries.Count -eq 0) {
    $sd = Get-CimInstance -Namespace root\wmi BatteryStaticData | Select-Object -First 1
    $fc = Get-CimInstance -Namespace root\wmi BatteryFullChargedCapacity | Select-Object -First 1
    $cc = Get-CimInstance -Namespace root\wmi BatteryCycleCount | Select-Object -First 1
    if ($sd -or $fc) {
      $result.batteries = @([ordered]@{
        id = "$($sd.DeviceName)"; manufacturer = "$($sd.ManufactureName)"; serial = "$($sd.SerialNumber)"
        chemistry = ''; designmWh = [int64]$sd.DesignedCapacity; fullmWh = [int64]$fc.FullChargedCapacity
        cycles = $(if ($cc) { [int64]$cc.CycleCount } else { $null })
      })
    }
  }

  $b0 = $wb | Select-Object -First 1
  $st = Get-CimInstance -Namespace root\wmi BatteryStatus | Select-Object -First 1
  $result.live = [ordered]@{
    percent       = $b0.EstimatedChargeRemaining
    status        = $b0.BatteryStatus
    runtimeMin    = $(if ($b0.EstimatedRunTime -and $b0.EstimatedRunTime -lt 71582788) { $b0.EstimatedRunTime } else { $null })
    acOnline      = $(if ($st) { [bool]$st.PowerOnline } else { $null })
    charging      = $(if ($st) { [bool]$st.Charging } else { $null })
    chargeRate    = $st.ChargeRate
    dischargeRate = $st.DischargeRate
    voltage       = $st.Voltage
    remainingmWh  = $st.RemainingCapacity
  }
}

Emit-Json $result
