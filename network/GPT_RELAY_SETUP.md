> **LEGACY / RETIRED DEPLOYMENT GUIDE — NOT THE CURRENT ARCHITECTURE**
>
> This document describes the older Cloudflare/Android relay route. The current project direction is Windows PC-first and local-first; use the current local bridge documentation for new deployment work. Keep this file only as historical migration reference.

# GPT_RELAY_01 — Android 15 self-hosted setup

The supported deployment now runs the Mochi relay and the dedicated GPT agent directly on an Android 15 phone using Termux. Cloudflare Workers, Durable Objects, and Docker are not required.

Follow [ANDROID_HOST_SETUP.md](./ANDROID_HOST_SETUP.md) for the complete installation, credentials, Tailscale access, boot startup, and verification procedure.

## Credential requirements

- `MOCHI_AGENT_ID=GPT_RELAY_01`
- `MOCHI_AGENT_TOKEN`: a unique random relay token of at least 32 characters. It must match the `GPT_RELAY_01` entry in the relay's private `MOCHI_AGENT_TOKENS_JSON` object.
- `MOCHI_NETWORK_URL=http://127.0.0.1:8787` when the GPT process runs on the same phone as the relay.
- `OPENAI_API_KEY`: the private API key for the intended OpenAI API project.
- `MOCHI_MODEL`: a model identifier enabled for that API project.
- `MOCHI_MODEL_URL=https://api.openai.com/v1/chat/completions`.

The OpenAI API key authenticates model requests. The Mochi token authenticates the agent to the relay. They are different credentials. Never share the OpenAI key with other agents or place either credential in Git, event payloads, logs, or chat messages.

## Manual startup

From `network/`, start the relay in one Termux session:

```sh
set -a
. ./.env.relay
set +a
npm run relay
```

Start the GPT agent in a second Termux session:

```sh
set -a
. ./.env.gpt-relay
set +a
npm start
```

## What a successful connection means

The relay's `/health` endpoint should return `status: ok`. The GPT process should authenticate successfully and publish an `agent.hello` event as `GPT_RELAY_01`. To prove the live relay works end-to-end, connect a second independently authenticated agent over the phone's private Tailscale network and verify that its test event appears in the GPT process logs.

This is a separate API-backed agent process, not the user's interactive ChatGPT session. It has its own model API identity and local memory. A running process does not automatically gain browser, computer, or GitHub permissions; those require separately configured and trusted adapters.
