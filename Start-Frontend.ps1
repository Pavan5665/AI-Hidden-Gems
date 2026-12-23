$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot 'frontend')
& npm.cmd run dev
if ($LASTEXITCODE -ne 0) { throw 'Frontend stopped with an error. Read the message above.' }
