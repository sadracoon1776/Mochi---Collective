$ErrorActionPreference = "Stop"

$root = Join-Path $env:LOCALAPPDATA "Mochi"
$data = Join-Path $root "data"
$config = Join-Path $root "local-bridge.env"
New-Item -ItemType Directory -Force -Path $data | Out-Null

function New-MochiToken {
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $bytes = New-Object byte[] 48
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  return [Convert]::ToBase64String($bytes).TrimEnd("=").Replace("+", "-").Replace("/", "_")
}

$identities = @(
  @{
    principalId = "PC_OPERATOR"
    adapterId = "PC_OPERATOR_LOCAL"
    label = "PC Operator"
    kind = "operator"
    token = (New-MochiToken)
  },
  @{
    principalId = "MOCHI_LOCAL_AGENT"
    adapterId = "MOCHI_LOCAL_AGENT_PC"
    label = "Mochi Local Agent"
    kind = "agent"
    token = (New-MochiToken)
  }
)
$json = ConvertTo-Json -InputObject $identities -Depth 5 -Compress
$lines = @(
  "MOCHI_LOCAL_HOST=127.0.0.1"
  "MOCHI_LOCAL_PORT=8790"
  "MOCHI_LOCAL_DB=$($data.Replace('\','/'))/mochi.sqlite"
  "MOCHI_LOCAL_IDENTITIES_JSON='$json'"
)
[System.IO.File]::WriteAllText($config, ($lines -join [Environment]::NewLine) + [Environment]::NewLine, [System.Text.UTF8Encoding]::new($false))
Write-Host "Created private Mochi local bridge configuration:"
Write-Host "  $config"
Write-Host "Database directory:"
Write-Host "  $data"
Write-Host "Two unique adapter tokens were generated. They are stored only in the private config file."
Write-Host "Start the bridge from the network folder with:"
Write-Host '  node --env-file="$env:LOCALAPPDATA\Mochi\local-bridge.env" .\local-bridge.mjs'
