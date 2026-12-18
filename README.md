# Full-stack developer showcase

A portfolio and interactive engineering lab built to demonstrate the technologies in Sudip Mohanty's resume through working features and small, separately deployable adapters.

## What is included

- React + TypeScript shell using TanStack Router, Context API, Material UI, Bootstrap CSS, and AG Grid.
- A separately built Module Federation form-designer remote using React Hook Form, mounted in an independent React root. Fields support keyboard and pointer reordering, required and range rules, and conditional visibility.
- NestJS with the Fastify adapter, exposing REST endpoints and a GraphQL API backed by PostgreSQL.
- An independent Express service for a small legacy-integration example.
- AWS Lambda and Azure Functions HTTP adapters around the capability showcase.
- Optional MongoDB and SQL Server containers for database learning exercises.
- Docker Compose, GitHub Actions, and Azure Pipelines CI examples.
- Interactive portfolio, dynamic form designer, inventory grid, and architecture lab.
- Responsive layouts, keyboard-friendly controls, and reduced-motion support.

The local app uses PostgreSQL as its functional database. MongoDB and SQL Server are opt-in lab containers, not silently substituted data stores. No cloud resources are created by this repository.

## Run locally

Requirements: Node.js 22.12+, npm, and a running Docker Desktop engine.

```powershell
npm install
Copy-Item .env.example .env
docker compose up -d postgres
$env:INVENTORY_WRITES_ENABLED = "true"
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The NestJS/Fastify API listens on port 4000 and is proxied through Vite. `npm run dev` first builds the remote, then serves it on port 4174. Rebuild and restart its preview after changing the remote. Run `npm run build`, `npm run lint`, and `npm test` for validation. PostgreSQL integration tests run when `TEST_DATABASE_URL` points to a dedicated test database; GitHub Actions provides one in an isolated service container.

To run browser tests, install Chromium once with `npx playwright install chromium`, then run `npm run test:e2e`. The tests start isolated host and remote servers on ports 15173 and 14174; the inventory browser test mocks the API. GitHub Actions also runs npm dependency auditing and GitHub CodeQL scanning. These checks do not replace testing against a real PostgreSQL server or a security review.

Frontend and backend unit tests use Jest with TypeScript; the shell also uses React Testing Library. The NestJS API's Jest unit tests mock database queries and can be run with `npm run test:unit --workspace @showcase/api-fastify`. The API's `test` script also runs TypeScript integration tests, including PostgreSQL and Redis tests when their dedicated test URLs are set.

The shell, form-designer remote, NestJS API, and Express API each have a separate path-filtered GitHub Actions validation workflow with lint, type-check, tests, and an 80% Jest coverage threshold for statements, branches, functions, and lines. The NestJS workflow also runs its PostgreSQL integration test. The shared CI workflow runs browser tests, dependency auditing, CodeQL, and an offline, redacted Gitleaks Git-history scan. These workflows validate changes; deployment stages are not configured yet.

Dependabot is configured to propose weekly npm workspace and GitHub Actions updates; npm minor and patch version updates are grouped. Dependabot alerts and security updates must also be enabled in GitHub repository settings to receive vulnerability-fix pull requests separately. Review these pull requests and their CI results before merging; updates are not merged automatically. Dependabot security updates address dependencies, not SAST findings.

### Portfolio assistant

The overview page includes an optional Gemini-powered assistant. Set `GEMINI_API_KEY` in the API process, not in frontend variables or source control. The default model is `gemini-3.5-flash-lite`; `GEMINI_MODEL` can select another model available to the account. Verify the provider's current free-tier eligibility, quotas, terms, and billing settings before enabling it.

The assistant matches question keywords against a curated set of public profile and project facts, including career history, skills, location, contact details, and project architecture. It selects up to three matching topics and optionally asks Gemini to produce a natural, more elaborate answer. The selected visitor question and facts are sent to Gemini only when `GEMINI_API_KEY` is configured; without a key, the API returns a verified, fact-based fallback answer. It does not retrieve the source repository, perform semantic search, retain chat history, or answer questions outside the curated facts. Gemini may use content sent on its free tier to improve its products. The key stays on the server. Avoid entering sensitive information.

The API limits model calls to five per minute and 50 per day **per process**; restarts reset these limits and multiple instances do not share them. This is not sufficient abuse or cost protection for a public deployment. Without a key, matching questions return an explicit configuration error. Provider failures are reported rather than silently replaced with generated answers.

### Form database

Created forms are stored in PostgreSQL tables `form_definitions` and `form_submissions`. Set `DATABASE_URL` to a PostgreSQL connection URL for local or hosted database use. The migration is at `services/api-fastify/migrations/001_form_catalog.sql`.

The inventory page loads the active server-backed form and submits form values to `/api/forms/submissions`. If PostgreSQL is unavailable, the API returns an explicit 503 and the form designer retains an offline browser catalog.

A free PostgreSQL provider can be added as an external managed database. Managed identity/Entra-only PostgreSQL should be configured separately from the public Free-tier application plan; do not commit database credentials or connection strings.

### Microfrontend boundary

The TanStack Router shell owns navigation and loads `form_designer/mount` at `/forms`. The remote is built and versioned separately, exposes a `mount(element)` function, and returns a cleanup function; React is isolated in each root. The shell supplies the current shared visual styles. Other pages are still shell components, not independent microfrontends. The remote URL is fixed at **host build time** via `FORM_DESIGNER_REMOTE_URL` and defaults to `http://localhost:4174/remoteEntry.js`. For any hosted deployment, build the host with an HTTPS remote URL, serve the remote assets with CORS allowing the host origin, and configure SPA route fallback and the API proxy. No deployment configuration is provided yet.

To start the optional database lab containers:

```powershell
docker compose --profile data-lab up -d
```

Compose reads its database passwords from `.env`. The example values are for local development only; change both the PostgreSQL password and `DATABASE_URL` together if you change the defaults. The API does not automatically load `.env`; set `DATABASE_URL` in the shell when overriding its local default. Both Compose password variables must be present even when the optional SQL Server profile is not started. Do not use the example credentials outside a local machine.

Inventory writes are disabled by default. The PowerShell command above enables unauthenticated writes only for local development. Do not set `INVENTORY_WRITES_ENABLED=true` on a public deployment; the deployed inventory should remain read-only. The API defaults to binding to `127.0.0.1`; set `HOST=0.0.0.0` in a hosted deployment.

For optional read-only Redis caching, start `docker compose up -d redis postgres`, remove `INVENTORY_WRITES_ENABLED` from the shell, and set `$env:REDIS_URL = "redis://127.0.0.1:6379"`. The API caches inventory for up to 15 seconds; external database changes may not appear immediately. Configuring Redis together with inventory writes fails at startup. When configured, Redis failures fail requests rather than silently bypassing the cache; restart the API after restoring Redis. Use a dedicated, authenticated, TLS-protected Redis service in hosted environments; the local container is not suitable for public exposure. The API does not automatically load `.env`.

Redis integration tests run when `TEST_REDIS_URL` points to a dedicated test instance; they delete the `showcase:inventory:v1` key. CI supplies an isolated Redis service.

The settings page uses Microsoft Entra sign-in. Set `ENTRA_TENANT_ID`, `ENTRA_API_CLIENT_ID`, and `ENTRA_SPA_CLIENT_ID` in the API process, and the corresponding `VITE_ENTRA_*` variables in the frontend build. The SPA redirect URI must match the browser origin in its Entra registration. The API validates the signed access token, tenant, issuer, audience, delegated scope, calling SPA and administrator role before accepting changes. Public settings contain no secrets. Without complete Entra configuration, writes are disabled. The PostgreSQL-backed query timeout applies to the inventory TanStack Query requests; failed settings requests are shown rather than silently ignored.

For collaboration, set `COLLABORATION_ORIGINS=http://localhost:5173` and the three `ENTRA_*` variables in the API process. Build the form-designer remote with `VITE_COLLABORATION_ENABLED=true` and the three `VITE_ENTRA_*` variables. The shell's Vite proxy forwards WebSocket traffic to the API. `VITE_COLLABORATION_URL` can point the remote to a different API origin. The remote's `VITE_*` variables are build-time settings, separate from the shell build. Sign in with an account assigned `Settings.Admin` or `System.Admin`; the server validates the access token before sending or accepting shared forms and disconnects when it expires. Sign in again to reconnect. The API stores one shared form in PostgreSQL; saving uses revisions to reject conflicting updates. Unsaved drafts are retained when another client changes the form; reloading discards them.

The origin allowlist is not authorization on its own. Collaboration's connection and request limits are process-local and use the direct peer address; broadcasts do not propagate across multiple API instances. Public deployment still requires live Entra validation, trusted proxy handling, distributed abuse protection and cross-instance messaging. Existing connections are valid until token expiration; role changes are not immediately reflected in issued tokens.

## Showcase map

| Area | Demonstration |
| --- | --- |
| Portfolio | Resume profile, projects, experience, and skill map |
| Form Designer | Federated remote with reorderable fields, validation and visibility rules, and live form preview; optional local-only collaboration |
| Inventory | AG Grid backed by NestJS/Fastify REST; GraphQL query available at `/graphql` |
| Architecture Lab | Microfrontend boundaries, React Router compatibility example, Express, cloud adapters, and database options |

Azure and AWS adapters are examples for local development. Deployment is intentionally deferred; no cloud credentials or infrastructure are required to run the app.

This is a local development showcase, **not production-ready**: enabling inventory writes provides no authentication or authorization, and the sample credentials and optional database containers must not be exposed publicly.
