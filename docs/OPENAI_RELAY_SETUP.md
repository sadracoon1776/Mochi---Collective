# Mochi Collective — OpenAI Relay Credentials

## Security status

**Do not commit API keys to this repository.** The OpenAI API key shared during setup has been exposed and must be revoked. Generate a replacement before enabling the relay.

## Required runtime configuration

Set these values in the deployment environment (GitHub Actions Secrets, hosting-provider secrets, or a local untracked `.env` file):

- `OPENAI_API_KEY` — replacement OpenAI secret key (secret; never commit or log it)
- `OPENAI_PROJECT_ID` — OpenAI project identifier, if the client/integration requires it

Do not put real credentials in YAML, JSON, source files, issues, pull requests, logs, or agent prompts.

## GitHub Actions

1. Open the repository **Settings → Secrets and variables → Actions**.
2. Choose **New repository secret**.
3. Set the name to `OPENAI_API_KEY` and paste the newly generated replacement key as its value.
4. If workflows need the project identifier, add `OPENAI_PROJECT_ID` as a repository variable (not a secret) or as a secret according to the deployment's policy.
5. In workflow YAML, expose the key only to the step that needs it:

```yaml
env:
  OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
```

Never echo the variable or enable shell tracing (`set -x`) around credential use.

## Local development

Create an untracked `.env` file:

```dotenv
OPENAI_API_KEY=replace_with_new_secret
OPENAI_PROJECT_ID=replace_with_project_id_if_needed
```

Ensure `.env` is listed in `.gitignore`. Load it with the project's approved environment-variable loader. Do not commit the file.

## Agent boundary

Only the trusted relay service should receive `OPENAI_API_KEY`. Individual or anonymous agents should authenticate to the relay using scoped relay credentials; never distribute the OpenAI master key to agents.

## Rotation checklist

- Revoke every key exposed in chat or other untrusted locations.
- Create a replacement key in the intended OpenAI project.
- Store it directly in the deployment secret manager.
- Restart/redeploy the relay and perform a minimal authentication test.
- Confirm logs and repository history contain no credential values.
