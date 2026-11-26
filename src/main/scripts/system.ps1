$cs   = Get-CimInstance Win32_ComputerSystem
$bios = Get-CimInstance Win32_BIOS
$bb   = Get-CimInstance Win32_BaseBoard
$csp  = Get-CimInstance Win32_ComputerSystemProduct
$enc  = Get-CimInstance Win32_SystemEnclosure | Select-Object -First 1
$id   = [Security.Principal.WindowsIdentity]::GetCurrent()
$isAdmin = ([Security.Principal.WindowsPrincipal]$id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

Emit-Json ([ordered]@{
  isAdmin        = $isAdmin
  computerName   = $env:COMPUTERNAME
  manufacturer   = "$($cs.Manufacturer)".Trim()
  model          = "$($cs.Model)".Trim()
  family         = "$($cs.SystemFamily)".Trim()
  sku            = "$($cs.SystemSKUNumber)".Trim()
  productName    = "$($csp.Name)".Trim()
  productVersion = "$($csp.Version)".Trim()
  uuid           = "$($csp.UUID)"
  serial         = "$($bios.SerialNumber)".Trim()
  biosVendor     = "$($bios.Manufacturer)".Trim()
  biosVersion    = "$($bios.SMBIOSBIOSVersion)".Trim()
  biosDate       = Fmt-Date $bios.ReleaseDate
  boardMaker     = "$($bb.Manufacturer)".Trim()
  boardProduct   = "$($bb.Product)".Trim()
  boardSerial    = "$($bb.SerialNumber)".Trim()
  chassisTypes   = @($enc.ChassisTypes | ForEach-Object { [int]$_ })
  enclosureSerial= "$($enc.SerialNumber)".Trim()
  pcSystemType   = $cs.PCSystemType
  partOfDomain   = [bool]$cs.PartOfDomain
  domain         = "$($cs.Domain)"
})
