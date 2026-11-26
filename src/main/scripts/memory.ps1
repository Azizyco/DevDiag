$mods = @(Get-CimInstance Win32_PhysicalMemory | ForEach-Object {
  [ordered]@{
    slot       = "$($_.DeviceLocator)".Trim()
    bank       = "$($_.BankLabel)".Trim()
    sizeGB     = [math]::Round($_.Capacity / 1GB, 1)
    speed      = $_.Speed
    configured = $_.ConfiguredClockSpeed
    maker      = "$($_.Manufacturer)".Trim()
    part       = "$($_.PartNumber)".Trim()
    serial     = "$($_.SerialNumber)".Trim()
    smbiosType = $_.SMBIOSMemoryType
    formFactor = $_.FormFactor
  }
})

$arrays = @(Get-CimInstance Win32_PhysicalMemoryArray | Where-Object { $_.Use -eq 3 -or $_.Use -eq $null })
$slots = ($arrays | Measure-Object MemoryDevices -Sum).Sum
$maxKB = ($arrays | ForEach-Object { if ($_.MaxCapacityEx) { $_.MaxCapacityEx } else { $_.MaxCapacity } } | Measure-Object -Sum).Sum

$os = Get-CimInstance Win32_OperatingSystem

Emit-Json ([ordered]@{
  modules     = $mods
  slots       = $slots
  maxGB       = $(if ($maxKB) { [math]::Round($maxKB / 1MB) } else { $null })
  installedGB = [math]::Round((($mods | ForEach-Object { $_.sizeGB }) | Measure-Object -Sum).Sum, 1)
  visibleGB   = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
  freeGB      = [math]::Round($os.FreePhysicalMemory / 1MB, 1)
})
