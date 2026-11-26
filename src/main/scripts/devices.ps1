$all = @(Get-CimInstance Win32_PnPEntity)

$problems = @($all | Where-Object { $_.ConfigManagerErrorCode -ne 0 -and $_.ConfigManagerErrorCode -ne 45 -and $_.ConfigManagerErrorCode -ne $null } | ForEach-Object {
  [ordered]@{ name = "$($_.Name)"; class = "$($_.PNPClass)"; code = [int]$_.ConfigManagerErrorCode; id = "$($_.PNPDeviceID)" }
})

function Pick($cls, $re) {
  return ,@($all | Where-Object { ($cls -contains "$($_.PNPClass)") -and ("$($_.Name)" -match $re) } | ForEach-Object {
    [ordered]@{ name = "$($_.Name)"; status = "$($_.Status)"; code = [int]$_.ConfigManagerErrorCode }
  })
}

Emit-Json ([ordered]@{
  totalDevices = $all.Count
  problems     = $problems
  cameras      = Pick @('Camera', 'Image') '.'
  audio        = @(Get-CimInstance Win32_SoundDevice | ForEach-Object { [ordered]@{ name = "$($_.Name)"; status = "$($_.Status)" } })
  biometric    = Pick @('Biometric') '.'
  touchscreen  = Pick @('HIDClass') 'touch ?screen'
  keyboards    = Pick @('Keyboard') '.'
  pointing     = Pick @('Mouse', 'HIDClass') 'touch ?pad|precision|mouse|pointing|trackpoint'
  cardReader   = Pick @('SDHost', 'MTD', 'USB', 'DiskDrive') 'card reader|sd host|sdxc|sd/mmc|realtek pcie card'
  thunderbolt  = Pick @('System', 'USB', 'SoftwareComponent') 'thunderbolt|usb4'
})
