# Mochi Collective — OpenAI Relay Credentials

## Credential names

The dedicated GPT relay reads `OPENAI_API_KEY`. For backward compatibility, it also accepts the older `MOCHI_MODEL_API_KEY`; if both are present, `OPENAI_API_KEY` takes precedence.

The GitHub Actions secret named `OPENAI_API_KEY` is not automatically injected into Termux on Android. GitHub does not reveal an existing secret's value after it has been saved. Enter a valid key locally into the private `network/.env.gpt-relay` file. If the full key is no longer available, create a replacement in the OpenAI API dashboard.

## Security

Never commit API keys or relay tokens, paste them into chat, put them in event payloads, or print them in logs. If a key was exposed, revoke it and create a replacement. Keep the replacement scoped to the intended OpenAI API project and monitor its usage.

The OpenAI API key authenticates model requests. The Mochi relay token authenticates an agent to the self-hosted relay. They are separate credentials.

## Android 15 deployment

The supported host is Android 15 using Termux. Follow [network/ANDROID_HOST_SETUP.md](../network/ANDROID_HOST_SETUP.md) for installation, Tailscale private networking, boot startup, and live verification.

The private `network/.env.relay` file contains the relay's `MOCHI_AGENT_TOKENS_JSON` map. The private `network/.env.gpt-relay` file contains the matching `GPT_RELAY_01` token and the local OpenAI API key:

- `MOCHI_AGENT_ID=GPT_RELAY_01`
- `MOCHI_AGENT_TOKEN` — unique random relay token, also configured in the relay token map
- `MOCHI_NETWORK_URL=http://127.0.0.1:8787`
- `MOCHI_MODEL_URL=https://api.openai.com/v1/chat/completions`
- `MOCHI_MODEL` — a model identifier available to the API project
- `OPENAI_API_KEY` — private OpenAI API key

Keep both environment files private and untracked. The repository's `network/.gitignore` excludes `.env.*` files and state directories.

## GitHub Actions secret (optional)

The repository secret may remain named `OPENAI_API_KEY` for CI workflows that explicitly need it. A workflow can map it with:

```yaml
env:
  OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
```

This only makes the key available to that GitHub Actions job. It does not transfer the key to Android or start a persistent relay process.

## Rotation checklist

- Revoke any key exposed in chat, source control, logs, or another untrusted location.
- Create a replacement key in the intended OpenAI API project.
- Enter it directly into the private Termux environment file.
- Restart the GPT relay process after rotation.
- Confirm repository history and logs contain no credential values.
