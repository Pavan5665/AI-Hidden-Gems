param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$pythonReady = Test-Path -LiteralPath (Join-Path $PSScriptRoot 'backend\.venv\Scripts\python.exe')
$nodeReady = Test-Path -LiteralPath (Join-Path $PSScriptRoot 'frontend\node_modules\next\package.json')
Write-Host "Project folder: $PSScriptRoot"
if ($CheckOnly) {
    Write-Host "Python environment installed: $pythonReady"
    Write-Host "Frontend dependencies installed: $nodeReady"
    exit 0
}
foreach ($port in @(8000, 3000)) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $task = $client.ConnectAsync('127.0.0.1', $port)
        $null = $task.Wait(700)
        if ($client.Connected) { throw "Port $port is already in use. Stop the earlier project's terminal with Ctrl+C before starting this folder." }
    } catch [System.AggregateException] {
        # A refused connection means this port is free.
    } finally { $client.Dispose() }
}
if (-not $pythonReady -or -not $nodeReady) {
    Write-Host 'Installing dependencies for this folder. First setup needs internet.'
    & (Join-Path $PSScriptRoot 'Setup-Project.ps1')
}
foreach ($script in @('Start-Backend.ps1', 'Start-Frontend.ps1')) {
    $scriptPath = Join-Path $PSScriptRoot $script
    # The owner requests two visible server terminals.
    Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoExit', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $scriptPath + '"')) -WorkingDirectory $PSScriptRoot -WindowStyle Normal
}
Write-Host 'Keep both server windows open. Open http://localhost:3000 once they are ready.'
