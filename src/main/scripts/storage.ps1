$disks = @(Get-PhysicalDisk | ForEach-Object {
  $r = $_ | Get-StorageReliabilityCounter
  $hasRel = $false
  if ($r -and ($r.PowerOnHours -ne $null -or $r.Wear -ne $null -or $r.Temperature)) { $hasRel = $true }
  [ordered]@{
    id           = "$($_.DeviceId)"
    name         = "$($_.FriendlyName)".Trim()
    serial       = "$($_.SerialNumber)".Trim()
    media        = "$($_.MediaType)"
    bus          = "$($_.BusType)"
    sizeGB       = [math]::Round($_.Size / 1GB)
    health       = "$($_.HealthStatus)"
    opStatus     = (@($_.OperationalStatus) -join ', ')
    firmware     = "$($_.FirmwareVersion)".Trim()
    spindle      = $_.SpindleSpeed
    reliability  = $hasRel
    wear         = $r.Wear
    tempC        = $r.Temperature
    tempMaxC     = $r.TemperatureMax
    powerOnHours = $r.PowerOnHours
    readErrors   = $r.ReadErrorsUncorrected
    writeErrors  = $r.WriteErrorsUncorrected
    startStop    = $r.StartStopCycleCount
    loadUnload   = $r.LoadUnloadCycleCount
  }
})

$predict = @(Get-CimInstance -Namespace root\wmi MSStorageDriver_FailurePredictStatus | ForEach-Object {
  [ordered]@{ instance = "$($_.InstanceName)"; predictFailure = [bool]$_.PredictFailure }
})

$vols = @(Get-Volume | Where-Object { $_.DriveLetter } | ForEach-Object {
  [ordered]@{
    letter = "$($_.DriveLetter)"
    label  = "$($_.FileSystemLabel)"
    fs     = "$($_.FileSystem)"
    type   = "$($_.DriveType)"
    sizeGB = [math]::Round($_.Size / 1GB, 1)
    freeGB = [math]::Round($_.SizeRemaining / 1GB, 1)
  }
})

Emit-Json ([ordered]@{ disks = $disks; predict = $predict; volumes = $vols })
