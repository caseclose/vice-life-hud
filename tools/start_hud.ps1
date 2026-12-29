#!/usr/bin/env pwsh
<#
.SYNOPSIS
  Launch VICE LIFE HUD local real-time server on Windows (PowerShell).
.EXAMPLE
  .\tools\start_hud.ps1
  .\tools\start_hud.ps1 --background
  .\tools\start_hud.ps1 --rebuild --restart --background
#>
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Script = Join-Path $Root "tools\start_hud.py"

$PyCmd = $null
if (Get-Command py -ErrorAction SilentlyContinue) {
    $PyCmd = @("py", "-3")
} elseif (Get-Command python -ErrorAction SilentlyContinue) {
    $PyCmd = @("python")
} elseif (Get-Command python3 -ErrorAction SilentlyContinue) {
    $PyCmd = @("python3")
} else {
    Write-Error "Python 3 not found. Please install Python 3.9+ from https://www.python.org/"
    exit 1
}

if ($PyCmd.Length -eq 2) {
    & $PyCmd[0] $PyCmd[1] $Script @args
} else {
    & $PyCmd[0] $Script @args
}
exit $LASTEXITCODE
