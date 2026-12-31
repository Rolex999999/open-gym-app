# Builds the app file for a release, without the owner's signature. See docs/RELEASING.md.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)

function Invoke-Step($Name, [scriptblock]$Step) {
  Write-Host "`n== $Name" -ForegroundColor Cyan
  & $Step
  if ($LASTEXITCODE -ne 0) { throw "$Name failed." }
}

if (git status --porcelain) { throw 'Commit or undo your changes first, so that the app matches the code on GitHub.' }
foreach ($name in 'JAVA_HOME', 'ANDROID_HOME') {
  if (-not (Test-Path "$([Environment]::GetEnvironmentVariable($name))")) { throw "Set $name first. See docs/RELEASING.md." }
}
$app = (Get-Content app.json -Raw -Encoding UTF8 | ConvertFrom-Json).expo

if ($args -notcontains '-SkipChecks') {
  Invoke-Step 'Lint' { npm run lint }
  Invoke-Step 'Types' { npm run typecheck }
  Invoke-Step 'Tests' { npm test }
}
Invoke-Step 'Android project' { npx expo prebuild --clean --no-install --platform android }
Invoke-Step 'Build' {
  Push-Location android
  try { .\gradlew.bat :app:assembleRelease '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a' --max-workers=4 --no-daemon -I ..\scripts\hide-user-name.init.gradle }
  finally { Pop-Location }
}
# The app is public, so it must not name the person who built it.
$private = (Split-Path $HOME -Leaf) -replace ' .*$', ''
$built = 'android\app\build\outputs\apk\release\app-release.apk'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead("$PWD\$built")
try {
  foreach ($entry in $zip.Entries) {
    $reader = [IO.StreamReader]::new($entry.Open(), [Text.Encoding]::GetEncoding(28591))
    $found = $reader.ReadToEnd() -match "[\\/]Users[\\/]+$([regex]::Escape($private))"
    $reader.Dispose()
    if ($found) { throw "$($entry.FullName) contains your Windows user name." }
  }
} finally { $zip.Dispose() }
Invoke-Step 'Licenses' { node scripts/build-licenses.mjs --check }

New-Item -ItemType Directory -Force dist | Out-Null
$file = "dist\PhotoGym-$($app.version)-unsigned.apk"
Copy-Item $built $file -Force
Write-Host "`n$file is ready to sign (version $($app.version), number $($app.android.versionCode))." -ForegroundColor Green
Write-Host 'It still has the public test signature. Do not share it.'
