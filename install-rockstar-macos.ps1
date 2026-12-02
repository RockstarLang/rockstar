#!/usr/bin/env pwsh
# Builds the native (AOT) Rockstar binary for macOS and installs it to /usr/local/bin

param(
    [string]$InstallDir = "/usr/local/bin"
)

$ErrorActionPreference = "Stop"

if (-not $IsMacOS) {
    Write-Error "This script only runs on macOS."
    exit 1
}

# Pick the runtime identifier matching this Mac's CPU
$arch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture
switch ($arch) {
    "Arm64" { $rid = "osx-arm64" }
    "X64"   { $rid = "osx-x64" }
    default { Write-Error "Unsupported architecture: $arch"; exit 1 }
}

$repoRoot   = $PSScriptRoot
$project    = Join-Path $repoRoot "Starship/Rockstar"
$outputDir  = Join-Path $repoRoot "Starship/Rockstar/bin/publish/$rid"
$binary     = Join-Path $outputDir "rockstar"
$target     = Join-Path $InstallDir "rockstar"

Write-Host "Building Rockstar native binary for $rid..." -ForegroundColor Cyan
dotnet publish $project -o $outputDir -r $rid -c Release
if ($LASTEXITCODE -ne 0) { Write-Error "dotnet publish failed."; exit $LASTEXITCODE }

if (-not (Test-Path $binary)) {
    Write-Error "Build succeeded but binary not found at $binary"
    exit 1
}

# Use sudo only if we can't write to the install directory
$sudo = @()
if (-not (Test-Path $InstallDir)) {
    try { New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null }
    catch { & sudo mkdir -p $InstallDir }
}
try {
    $probe = Join-Path $InstallDir ".rockstar-write-test"
    [System.IO.File]::WriteAllText($probe, "")
    Remove-Item $probe -Force
} catch {
    $sudo = @("sudo")
    Write-Host "$InstallDir is not writable; using sudo." -ForegroundColor Yellow
}

function Invoke-Maybe-Sudo([string]$cmd, [string[]]$cmdArgs) {
    if ($sudo.Count -gt 0) { & sudo $cmd @cmdArgs } else { & $cmd @cmdArgs }
    if ($LASTEXITCODE -ne 0) { throw "$cmd $($cmdArgs -join ' ') failed with exit code $LASTEXITCODE" }
}

Write-Host "Installing to $target..." -ForegroundColor Cyan
Invoke-Maybe-Sudo "cp" @("-f", $binary, $target)

# Make it executable
Invoke-Maybe-Sudo "chmod" @("+x", $target)

# Remove the quarantine attribute so Gatekeeper doesn't block it
$xattrArgs = @("-d", "com.apple.quarantine", $target)
if ($sudo.Count -gt 0) { & sudo xattr @xattrArgs 2>$null } else { & xattr @xattrArgs 2>$null }
$global:LASTEXITCODE = 0  # xattr -d fails if the attribute wasn't set; that's fine

Write-Host "Installed:" -ForegroundColor Green
& $target --version
