# Release Pipeline

The release pipeline is implemented in `.github/workflows/release-pipeline.yml` and mirrors the stages in `azure-pipelines.yml`.

## Stages

1. **Install** — `npm ci`
2. **Validation** — lint, typecheck, unit tests
3. **Build** — all frontend, remote, API, and adapter workspaces
4. **SAST** — CodeQL, Semgrep, and optional Sonar/Synopsys scans
5. **Image build** — Docker image for `services/api-fastify`
6. **Container scan** — optional Prisma Cloud Compute/Twistlock scan
7. **Deployment** — Azure Static Web Apps plus Container Apps Bicep redeploy

## Required deployment variables

GitHub repository variables:

- `AZURE_SUBSCRIPTION_ID`
- `AZURE_RESOURCE_GROUP`
- `SONAR_ENABLED=true`, `SONAR_HOST_URL`, and `SONAR_PROJECT_KEY` for Sonar
- `SYNOPSYS_ENABLED=true`, `SYNOPSYS_BLACK_DUCK_URL`, and `BLACK_DUCK_PROJECT_NAME` for Synopsys
- `TWISTLOCK_ENABLED=true` and `PRISMA_TWISTLOCK_URL` for Prisma Cloud Compute

GitHub repository secrets:

- `AZURE_CREDENTIALS`
- `AZURE_STATIC_WEB_APPS_API_TOKEN_PURPLE_BUSH_02C5DFF0F`
- `SONAR_TOKEN`
- `SYNOPSYS_BLACK_DUCK_TOKEN`
- `PRISMA_TWISTLOCK_USER`
- `PRISMA_TWISTLOCK_PASSWORD`

GitHub Actions supplies `GITHUB_TOKEN` automatically for GHCR push and pull request operations.

## SAST autofix

`.github/workflows/sast-autofix.yml` applies deterministic `oxlint --fix` changes and Semgrep autofix rules. It opens a reviewable pull request; it never silently merges or suppresses findings.

Run locally with:

```powershell
npm run sast:autofix
```

Review every generated diff before merge.
