$os = Get-CimInstance Win32_OperatingSystem
$cv = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'

# --- Windows license -------------------------------------------------------
$lic = Get-CimInstance SoftwareLicensingProduct -Filter "ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' AND PartialProductKey IS NOT NULL" |
  Select-Object -First 1
$svc = Get-CimInstance SoftwareLicensingService
$kmsHost = $null
if ($lic) {
  if ($lic.KeyManagementServiceMachine) { $kmsHost = $lic.KeyManagementServiceMachine }
  elseif ($lic.DiscoveredKeyManagementServiceMachineName) { $kmsHost = $lic.DiscoveredKeyManagementServiceMachineName }
}
if (-not $kmsHost -and $svc.KeyManagementServiceMachine) { $kmsHost = $svc.KeyManagementServiceMachine }

# --- Corporate enrolment (Azure AD / domain / MDM) -------------------------
$ds = ((dsregcmd /status) 2>$null) -join "`n"
$aad = $ds -match 'AzureAdJoined\s*:\s*YES'
$dj  = $ds -match 'DomainJoined\s*:\s*YES'
$ej  = $ds -match 'EnterpriseJoined\s*:\s*YES'
$tenant = $null
if ($ds -match 'TenantName\s*:\s*(.+)') { $tenant = $Matches[1].Trim() }

$mdm = @()
Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Enrollments' | ForEach-Object {
  $p = Get-ItemProperty $_.PSPath
  # 'Deploy/Cloud/Local Authority' are built-in Windows 11 entries, not real MDM
  if ($p.ProviderID -and "$($p.ProviderID)".Trim() -ne '' -and "$($p.ProviderID)" -notmatch '^(Deploy|Cloud|Local) Authority$') {
    $mdm += [ordered]@{ provider = "$($p.ProviderID)"; upn = "$($p.UPN)"; state = $p.EnrollmentState }
  }
}

# --- BitLocker / device encryption on C: ------------------------------------
$bl = $null
try {
  $bl = (New-Object -ComObject Shell.Application).NameSpace('C:').Self.ExtendedProperty('System.Volume.BitLockerProtection')
} catch {}

# --- TPM (non-admin: via PnP) -----------------------------------------------
$tpm = Get-CimInstance Win32_PnPEntity -Filter "PNPClass='SecurityDevices'" | Where-Object { $_.Name -match 'Trusted Platform' } | Select-Object -First 1

$installRaw = $cv.InstallDate
$installDate = $null
if ($installRaw) { $installDate = ([DateTimeOffset]::FromUnixTimeSeconds([int64]$installRaw)).LocalDateTime.ToString('o') }

Emit-Json ([ordered]@{
  caption        = "$($os.Caption)".Trim()
  version        = "$($os.Version)"
  build          = "$($os.BuildNumber).$($cv.UBR)"
  displayVersion = "$($cv.DisplayVersion)"
  edition        = "$($cv.EditionID)"
  arch           = "$($os.OSArchitecture)"
  installDate    = $installDate
  lastBoot       = Fmt-Date $os.LastBootUpTime
  registeredOwner= "$($os.RegisteredUser)"
  registeredOrg  = "$($os.Organization)"
  license = [ordered]@{
    found        = [bool]$lic
    status       = $lic.LicenseStatus
    channel      = "$($lic.ProductKeyChannel)"
    name         = "$($lic.Name)"
    description  = "$($lic.Description)"
    partialKey   = "$($lic.PartialProductKey)"
    kmsHost      = $kmsHost
    oemKeyInBios = [bool]$svc.OA3xOriginalProductKey
  }
  enrolment = [ordered]@{
    azureAdJoined    = $aad
    domainJoined     = $dj
    enterpriseJoined = $ej
    tenant           = $tenant
    mdm              = $mdm
  }
  bitlocker = $bl
  tpm       = $(if ($tpm) { "$($tpm.Name)" } else { $null })
})
