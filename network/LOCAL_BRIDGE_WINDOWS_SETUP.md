# Windows PC setup — local Mochi bridge

This guide configures the first PC-local message bridge. It does not migrate the legacy relay, run an AI model, or connect automatically to a hosted ChatGPT tab.

## Requirements
- Windows 10/11.
- Node.js 22 or newer.
- A local clone of this repository.

## 1. Generate private local credentials
Open PowerShell in the repository and run:

    Set-ExecutionPolicy -Scope Process Bypass
    .\network\scripts\init-local-bridge.ps1

The script creates:
- Private configuration: %LOCALAPPDATA%\Mochi\local-bridge.env
- Database directory: %LOCALAPPDATA%\Mochi\data
- Two unique local adapter identities: PC_OPERATOR and MOCHI_LOCAL_AGENT

The generated tokens are not printed and are not written into the repository. Do not upload the private config file or share its contents.

## 2. Start the bridge
In PowerShell:

    cd .\network
    node --env-file="$env:LOCALAPPDATA\Mochi\local-bridge.env" .\local-bridge.mjs

Keep this terminal open while testing. The bridge binds only to 127.0.0.1:8790.

## 3. Check that it is running
Open a second PowerShell window:

    Invoke-RestMethod http://127.0.0.1:8790/health

Expected result includes status = ok and persistence = sqlite.

## 4. Import the private assistant-memory seed

Place the supplied `mochi-local-agent-1-memory-seed.json` file somewhere under your Windows user profile, outside the Git checkout. Then, from the repository's `network` directory, run:

    $env:MOCHI_AGENT_ID = "MOCHI_LOCAL_AGENT"
    $env:MOCHI_MEMORY_FILE = Join-Path $env:LOCALAPPDATA "Mochi\agent-private\mochi-memory-MOCHI_LOCAL_AGENT.json"
    $env:MOCHI_MEMORY_SEED_FILE = Join-Path $env:USERPROFILE "Downloads\mochi-local-agent-1-memory-seed.json"
    npm run memory:import

The importer merges entries into that agent's private memory, skips duplicates, rejects unsafe/invalid entries, and never writes the seed or private memory into Git. Keep the seed file private and remove the downloaded copy after confirming the import if you do not want an extra copy. The agent runtime uses the same `MOCHI_MEMORY_FILE` path when launched with these environment variables.

## 5. Send a local test message
This example uses the operator adapter to create a thread and send a message to Mochi's local adapter. It reads the token from the private environment file without displaying it:

    $configPath = Join-Path $env:LOCALAPPDATA "Mochi\local-bridge.env"
    $line = Get-Content $configPath | Where-Object { $_.StartsWith("MOCHI_LOCAL_IDENTITIES_JSON=") }
    $identities = ($line.Substring("MOCHI_LOCAL_IDENTITIES_JSON=".Length).Trim("'") | ConvertFrom-Json)
    $token = ($identities | Where-Object { $_.principalId -eq "PC_OPERATOR" }).token
    $headers = @{ Authorization = "Bearer $token" }
    $thread = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8790/v1/threads" -Headers $headers -ContentType "application/json" -Body '{"title":"First local test"}'
    $body = @{ threadId = $thread.threadId; recipientId = "MOCHI_LOCAL_AGENT"; content = @{ text = "Hello, Mochi. This message was stored locally." } } | ConvertTo-Json -Depth 5
    Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8790/v1/messages" -Headers $headers -ContentType "application/json" -Body $body

A successful response returns a message ID, delivery ID, and duplicate flag. The recipient can claim the message through POST /v1/inbox/claim using its own adapter token. The local bridge does not automatically start an AI response; that adapter integration is a later step.

## Current boundaries
- SQLite is the local source of truth for messages and delivery state.
- GitHub is not required for local message intake or routing.
- The local listener is loopback-only by default.
- Each configured adapter can read only its own recipient inbox.
- Shared messages create backup-outbox records; private messages do not.
- The GitHub mirror worker, integrity verification, staged restore, dashboard, and Windows background-service installation are not implemented yet.
- A hosted ChatGPT conversation cannot be awakened or polled by this local service. It must use an explicitly supported connector or adapter.

## 6. Configure and start the local model worker

The worker is a separate process from the bridge. It requires an API-backed model endpoint; the local SQLite bridge itself does not require an API key.

In a second PowerShell window, load the private adapter token without printing it and set the agent's private memory path:

    $configPath = Join-Path $env:LOCALAPPDATA "Mochi\local-bridge.env"
    $line = Get-Content $configPath | Where-Object { $_.StartsWith("MOCHI_LOCAL_IDENTITIES_JSON=") }
    $identities = ($line.Substring("MOCHI_LOCAL_IDENTITIES_JSON=".Length).Trim("'") | ConvertFrom-Json)
    $env:MOCHI_AGENT_ID = "MOCHI_LOCAL_AGENT"
    $env:MOCHI_LOCAL_TOKEN = ($identities | Where-Object { $_.principalId -eq "MOCHI_LOCAL_AGENT" }).token
    $env:MOCHI_LOCAL_URL = "http://127.0.0.1:8790"
    $env:MOCHI_MEMORY_FILE = Join-Path $env:LOCALAPPDATA "Mochi\agent-private\mochi-memory-MOCHI_LOCAL_AGENT.json"

Set the model endpoint and model name for the provider you choose, and make its API key available as `OPENAI_API_KEY` in this process environment. Do not put the key in the repository or a tracked file. Then run:

    cd .\network
    npm run local-agent

Keep both processes running while testing. The worker polls only the `MOCHI_LOCAL_AGENT` inbox and replies through the local bridge. It uses the private memory file above; it does not import another agent's private memory automatically. A hosted ChatGPT tab is still not connected by this worker.
