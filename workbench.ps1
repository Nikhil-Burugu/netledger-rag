[CmdletBinding()]
param(
    [ValidateSet('start','build','check','graph-check','doctor','seed','test','smoke','evaluate','evaluate-baseline','stop','mcp')]
    [string]$Action = 'start',
    [switch]$Cloud
)

$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    # Do not pass private Aura exports into Compose's interpolation environment.
    $composeArgs = @('compose','--env-file','.env.example','-f','compose.yaml','-f','compose.netledger.yaml')
    if ($Cloud) {
        if (-not (Test-Path -LiteralPath '.env')) { throw 'Create .env from .env.example first.' }
        $composeArgs += @('-f','compose.cloud.yaml')
    }

    function Invoke-NetLedgerCompose {
        & docker @composeArgs @args
        if ($LASTEXITCODE -ne 0) { throw "Docker command failed with exit code $LASTEXITCODE." }
    }

    function Invoke-NetLedgerCli {
        Invoke-NetLedgerCompose run --rm -T --no-deps api python -m netrag.cli @args
    }

    switch ($Action) {
        'build'       { Invoke-NetLedgerCompose build api netledger }
        'check'       { Invoke-NetLedgerCli check }
        'graph-check' { Invoke-NetLedgerCli graph-check }
        'doctor'      { Invoke-NetLedgerCli doctor }
        'seed'        { Invoke-NetLedgerCli seed }
        'smoke' {
            if (-not $Cloud) { throw 'Use smoke -Cloud for a live synthetic test, or test for offline tests.' }
            Invoke-NetLedgerCompose run --rm -T --no-deps api python tests/smoke_cloud.py
        }
        'start' {
            Invoke-NetLedgerCompose build api netledger
            if ($Cloud) {
                Invoke-NetLedgerCli check
            }
            Invoke-NetLedgerCompose stop worker
            Invoke-NetLedgerCompose up -d --wait neo4j ipam-db netledger
            Invoke-NetLedgerCompose up -d --wait --force-recreate --no-deps worker api
            for ($attempt = 1; $attempt -le 90; $attempt++) {
                try {
                    $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8081/api/intelligence/health' -TimeoutSec 3
                    if ($health.status -eq 'ok') {
                        $state = Invoke-RestMethod -Uri 'http://127.0.0.1:8081/api/intelligence/sync' -TimeoutSec 3
                        if (-not $state.stale) { break }
                    }
                } catch {
                    if ($attempt -eq 90) { throw 'NetLedger could not reach Intelligence.' }
                }
                Start-Sleep -Seconds 1
            }
            if ($health.status -ne 'ok' -or -not $state -or $state.stale) { throw 'Intelligence did not become ready.' }
            Write-Output 'Open http://127.0.0.1:8081/ipam/intelligence'
        }
        'test' {
            if ($Cloud) { throw 'Run test without -Cloud. The provider tests use mock HTTP.' }
            Invoke-NetLedgerCompose run --rm -T --no-deps api python -m unittest discover -s tests -v
            Invoke-NetLedgerCompose run --rm -T --no-deps api python tests/worker_recovery.py
            $active = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/health'
            if ($active.profile -eq 'local') {
                Invoke-NetLedgerCompose exec -T api python tests/smoke_http.py
            } else {
                Write-Output 'HTTP tests skipped because the running service uses cloud providers.'
            }
        }
        'evaluate' {
            $name = if ($Cloud) { 'expanded-cloud.json' } else { 'expanded-local.json' }
            $folder = (New-Item -ItemType Directory -Path 'reports' -Force).FullName
            Invoke-NetLedgerCompose run --rm -T --no-deps -v "$($folder):/output" api python -m netrag.assessment --output "/output/$name"
            Write-Output "Saved reports/$name"
        }
        'evaluate-baseline' {
            $name = if ($Cloud) { 'cloud-week2.json' } else { 'week2-local.json' }
            $folder = (New-Item -ItemType Directory -Path 'reports' -Force).FullName
            Invoke-NetLedgerCompose run --rm -T --no-deps -v "$($folder):/output" api python -m netrag.cli evaluate --output "/output/$name"
            Write-Output "Saved reports/$name"
        }
        'mcp' {
            Invoke-NetLedgerCompose run --rm -T --no-deps api python -m netrag.mcp_server
        }
        'stop' { Invoke-NetLedgerCompose stop worker netledger ipam-db api neo4j }
    }
} finally {
    Pop-Location
}
