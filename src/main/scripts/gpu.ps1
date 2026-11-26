function Dec-Arr($a) { if ($a) { return (-join ($a | Where-Object { $_ -gt 0 } | ForEach-Object { [char]$_ })).Trim() } return '' }

# VRAM from registry (Win32_VideoController.AdapterRAM is capped at 4 GB)
$vram = @{}
Get-ChildItem 'HKLM:\SYSTEM\ControlSet001\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}' |
  Where-Object { $_.PSChildName -match '^\d{4}$' } | ForEach-Object {
    $p = Get-ItemProperty $_.PSPath
    $q = $p.'HardwareInformation.qwMemorySize'
    if (-not $q) { $q = $p.'HardwareInformation.MemorySize' ; if ($q -is [byte[]]) { $q = [BitConverter]::ToUInt32($q, 0) } }
    if ($p.DriverDesc -and $q) { $vram["$($p.DriverDesc)"] = [int64]$q }
  }

$gpus = @(Get-CimInstance Win32_VideoController | ForEach-Object {
  $mem = $vram["$($_.Name)"]
  if (-not $mem) { $mem = [int64]$_.AdapterRAM }
  [ordered]@{
    name          = "$($_.Name)".Trim()
    processor     = "$($_.VideoProcessor)".Trim()
    vramMB        = $(if ($mem) { [math]::Round($mem / 1MB) } else { $null })
    driverVersion = "$($_.DriverVersion)"
    driverDate    = Fmt-Date $_.DriverDate
    resX          = $_.CurrentHorizontalResolution
    resY          = $_.CurrentVerticalResolution
    refresh       = $_.CurrentRefreshRate
    status        = "$($_.Status)"
    errorCode     = $_.ConfigManagerErrorCode
    pnp           = "$($_.PNPDeviceID)"
  }
})

$params = @{}
Get-CimInstance -Namespace root\wmi WmiMonitorBasicDisplayParams | ForEach-Object { $params["$($_.InstanceName)"] = $_ }
$conns = @{}
Get-CimInstance -Namespace root\wmi WmiMonitorConnectionParams | ForEach-Object { $conns["$($_.InstanceName)"] = $_.VideoOutputTechnology }

$mons = @(Get-CimInstance -Namespace root\wmi WmiMonitorID | ForEach-Object {
  $inst = "$($_.InstanceName)"
  $bp = $params[$inst]
  $diag = $null
  if ($bp -and $bp.MaxHorizontalImageSize -gt 0) {
    $diag = [math]::Round([math]::Sqrt([math]::Pow($bp.MaxHorizontalImageSize, 2) + [math]::Pow($bp.MaxVerticalImageSize, 2)) / 2.54, 1)
  }
  $tech = $conns[$inst]
  [ordered]@{
    instance = $inst
    maker    = Dec-Arr $_.ManufacturerName
    product  = Dec-Arr $_.ProductCodeID
    name     = Dec-Arr $_.UserFriendlyName
    serial   = Dec-Arr $_.SerialNumberID
    year     = $_.YearOfManufacture
    week     = $_.WeekOfManufacture
    widthCm  = $bp.MaxHorizontalImageSize
    heightCm = $bp.MaxVerticalImageSize
    diagonalInch = $diag
    outputTech   = $tech
    internal = ($tech -eq 6 -or $tech -eq 11 -or $tech -eq 13 -or $tech -eq -2147483648 -or $tech -eq 2147483648)
  }
})

Emit-Json ([ordered]@{ gpus = $gpus; monitors = $mons })
