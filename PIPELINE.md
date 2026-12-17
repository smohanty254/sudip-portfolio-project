# Release Pipeline

The application pipelines are component-owned under `.github/workflows/` and share `.github/workflows/_application-pipeline.yml` for install, validation, build, SAST, image build, scan, and deployment stages. `azure-pipelines.yml` mirrors component change detection.

## Component workflows

- `frontend-shell.yml` — shell frontend changes
- `form-designer.yml` — form-designer remote changes
- `fastify-api.yml` — Fastify API, Fastify Dockerfile, infrastructure, or shared changes
- `express-api.yml` — Express API changes
- `sast-autofix.yml` — reviewable SAST and lint autofix pull requests

Shared files such as `package.json`, `package-lock.json`, and `shared/**` trigger the shell and form-designer pipelines. Fastify and Express also receive shared-file triggers. A change inside only one app does not run the other app pipelines.

## Stages

1. **Install** — `npm ci`
2. **Validation** — app-specific lint, typecheck, and unit tests
3. **Build** — app-specific build output
4. **SAST** — CodeQL and Semgrep
5. **Vendor scans** — optional Sonar, Synopsys, and Prisma Cloud Compute/Twistlock
6. **Image build** — only for Container API components
7. **Deployment** — static assets or the component-specific Container App/SWA deployment

## Required deployment variables

GitHub repository variables:

- `AZURE_DEPLOY_ENABLED=true`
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
