# Mochi Collective — OpenAI Relay Credentials

## Credential names and runtime behavior

The dedicated GPT relay reads **`OPENAI_API_KEY`**. For backward compatibility, it also accepts the older `MOCHI_MODEL_API_KEY` name; if both are present, `OPENAI_API_KEY` takes precedence.

The GitHub Actions secret named `OPENAI_API_KEY` is not automatically injected into a process running on your PC or a VPS. A workflow must explicitly map it, or the persistent agent host must receive it through its own private environment/secret manager.

## Security

Never commit API keys to this repository, paste them into chat, put them in event payloads, or print them in logs. If a key was exposed, revoke it and create a replacement. Keep the replacement scoped to the intended OpenAI API project and monitor its usage.

## Dedicated GPT relay configuration

The supported host is Android 15 using Termux. Follow `network/ANDROID_HOST_SETUP.md`. The GPT relay's private environment file is `network/.env.gpt-relay`. Start from `network/gpt-relay.env.example` and set:

- `MOCHI_AGENT_ID=GPT_RELAY_01`
- `MOCHI_AGENT_TOKEN` — unique relay token of at least 32 characters, also configured for this agent in Cloudflare's `MOCHI_AGENT_TOKENS_JSON` secret
- `MOCHI_NETWORK_URL` — deployed Cloudflare Worker base URL
- `MOCHI_MODEL_URL=https://api.openai.com/v1/chat/completions`
- `MOCHI_MODEL` — a model identifier available to the API project
- `OPENAI_API_KEY` — private OpenAI API key

The OpenAI API key authenticates model requests. The Mochi agent token authenticates to the relay. They are different credentials and must never be substituted for one another.

## GitHub Actions secret (optional)

The repository secret should be named exactly `OPENAI_API_KEY`. A workflow that needs the key must map it explicitly:

```yaml
env:
  OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
```

This mapping only makes the key available to that workflow step/job. It does not make the key available to a locally running Docker container or create a persistent agent process.

## Android deployment

Keep the real `.env.gpt-relay` file private and untracked. Verify it is ignored by Git before committing. Start the persistent agent from the `network` directory:

```sh
docker compose -f docker-compose.example.yml up -d --build gpt-relay-agent
docker compose -f docker-compose.example.yml logs -f gpt-relay-agent
```

A live connection also requires the Cloudflare Worker to be deployed and the agent's relay token to match the Worker secret. A successful container build is not proof of connectivity; verify an authenticated `agent.hello` event from `GPT_RELAY_01` and live event delivery.

## Rotation checklist

- Revoke any key exposed in chat, source control, logs, or another untrusted location.
- Create a replacement key in the intended OpenAI API project.
- Store it directly in the private environment/secret manager.
- Restart the GPT relay process after rotation.
- Confirm repository history and logs contain no credential values.
