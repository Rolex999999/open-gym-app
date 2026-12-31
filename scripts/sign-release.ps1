# Signs the app file with the owner's key. See docs/RELEASING.md.
#   .\scripts\sign-release.ps1 -Key "$HOME\gymapp-release.jks"
# Android's own tool asks for the password. This script never sees or stores it.
param([Parameter(Mandatory)][string]$Key, [string]$Alias = 'gymapp')
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)

if (-not (Test-Path $Key)) { throw "There is no key at $Key." }
$version = (Get-Content app.json -Raw -Encoding UTF8 | ConvertFrom-Json).expo.version
$unsigned = "dist\PhotoGym-$version-unsigned.apk"
# The same name every time, so that the README's download button always gets the newest one.
$signed = 'dist\PhotoGym.apk'
if (-not (Test-Path $unsigned)) { throw "Run scripts\build-release.ps1 first. $unsigned is missing." }

$tools = Get-ChildItem "$env:ANDROID_HOME\build-tools" -Directory |
  Where-Object { Test-Path "$($_.FullName)\apksigner.bat" } |
  Sort-Object { [version]($_.Name -replace '[^\d.].*$', '') } | Select-Object -Last 1
if (-not $tools) { throw 'Android build tools were not found. Set ANDROID_HOME.' }
$apksigner = "$($tools.FullName)\apksigner.bat"

if (Test-Path $signed) { Remove-Item $signed }
& $apksigner sign --ks $Key --ks-key-alias $Alias --v4-signing-enabled false --out $signed $unsigned
if ($LASTEXITCODE -ne 0) { throw 'Signing failed. Was the password right?' }

$certificate = & $apksigner verify --print-certs $signed
if ($LASTEXITCODE -ne 0) { throw 'The signature is not valid.' }
if ($certificate -match 'Android Debug') {
  Remove-Item $signed
  throw 'This is the public test key. Anyone could sign an update with it. Use your own key.'
}
$hash = (Get-FileHash $signed -Algorithm SHA256).Hash.ToLower()
[IO.File]::WriteAllText("$PWD\$signed.sha256", "$hash  $(Split-Path $signed -Leaf)`n")

$certificate | Where-Object { $_ -match 'DN|SHA-256' } | Write-Host
Write-Host "`n$signed (version $version) is ready. Its checksum is in $signed.sha256." -ForegroundColor Green
