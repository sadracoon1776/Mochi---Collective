$ErrorActionPreference = 'Stop'
$NetworkDir = Split-Path -Parent $PSScriptRoot
Push-Location $NetworkDir
$TempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("mochi-sqlite-check-" + [guid]::NewGuid().ToString('N'))
try {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 22 or newer is required.' }
    $NodeMajor = [int]((node -p "process.versions.node.split('.')[0]").Trim())
    if ($NodeMajor -lt 22) { throw "Node.js 22 or newer is required; found $NodeMajor." }
    New-Item -ItemType Directory -Force -Path $TempDir | Out-Null
    $env:MOCHI_SQLITE_CHECK_DB = Join-Path $TempDir 'schema-check.sqlite'
    node ./scripts/sqlite-check.mjs
    if ($LASTEXITCODE -ne 0) { throw 'SQLite schema validation failed.' }
} finally {
    Remove-Item Env:MOCHI_SQLITE_CHECK_DB -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $TempDir -Recurse -Force -ErrorAction SilentlyContinue
    Pop-Location
}
