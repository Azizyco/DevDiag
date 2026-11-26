$adapters = @(Get-NetAdapter -Physical | ForEach-Object {
  [ordered]@{
    name   = "$($_.Name)"
    desc   = "$($_.InterfaceDescription)"
    mac    = "$($_.MacAddress)"
    status = "$($_.Status)"
    speed  = "$($_.LinkSpeed)"
    media  = "$($_.PhysicalMediaType)"
    wifi   = ("$($_.PhysicalMediaType)" -match '802\.11|Wireless' -or "$($_.InterfaceDescription)" -match 'Wi-?Fi|Wireless|802\.11')
  }
})

$wl = ((netsh wlan show drivers) 2>$null) -join "`n"
$radio = @([regex]::Matches($wl, '802\.11[a-z]+') | ForEach-Object { $_.Value } | Select-Object -Unique)
$has6GHz = $wl -match '6\s*GHz'

$bt = @(Get-CimInstance Win32_PnPEntity -Filter "PNPClass='Bluetooth'" |
  Where-Object { "$($_.PNPDeviceID)" -match '^(USB|PCI|ACPI|UART|SDIO|BTHUSB)\\' } | ForEach-Object {
    [ordered]@{ name = "$($_.Name)"; status = "$($_.Status)"; errorCode = $_.ConfigManagerErrorCode }
  })

$ssid = $null
$wi = ((netsh wlan show interfaces) 2>$null) -join "`n"
if ($wi -match '(?m)^\s*SSID\s*:\s*(.+)$') { $ssid = $Matches[1].Trim() }

Emit-Json ([ordered]@{ adapters = $adapters; wifiRadio = $radio; wifi6GHz = $has6GHz; bluetooth = $bt; ssid = $ssid })
