# Device watcher loop: emits the current set of plug-and-play peripherals so the
# UI can diff it and show "device baru terdeteksi" while the user tests ports.
$classes = @('USB', 'DiskDrive', 'HIDClass', 'Mouse', 'Keyboard', 'Image', 'Camera', 'MEDIA', 'AudioEndpoint', 'Monitor', 'Net', 'WPD', 'Bluetooth', 'Ports')
while ($true) {
  $devs = @(Get-CimInstance Win32_PnPEntity -Property Name, PNPDeviceID, PNPClass, Status |
    Where-Object { $classes -contains "$($_.PNPClass)" } | ForEach-Object {
      [ordered]@{ id = "$($_.PNPDeviceID)"; name = "$($_.Name)"; cls = "$($_.PNPClass)" }
    })
  $net = @(Get-NetAdapter -Physical | ForEach-Object { [ordered]@{ name = "$($_.InterfaceDescription)"; status = "$($_.Status)"; speed = "$($_.LinkSpeed)" } })
  Emit-Line ([ordered]@{ t = [DateTimeOffset]::Now.ToUnixTimeMilliseconds(); devices = $devs; net = $net })
  Start-Sleep -Milliseconds 1200
}
