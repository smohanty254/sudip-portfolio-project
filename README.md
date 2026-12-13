# Full-stack developer showcase

A portfolio and interactive engineering lab built to demonstrate the technologies in Sudip Mohanty's resume through working features and small, separately deployable adapters.

## What is included

- React + TypeScript shell using TanStack Router, Context API, Material UI, Bootstrap CSS, and AG Grid.
- A separately built Module Federation form-designer remote using React Hook Form, mounted in an independent React root.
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
docker compose up -d postgres
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The NestJS/Fastify API listens on port 4000 and is proxied through Vite. `npm run dev` first builds the remote, then serves it on port 4174. Rebuild and restart its preview after changing the remote. Run `npm run build`, `npm run lint`, and `npm test` for validation. PostgreSQL integration tests run when `TEST_DATABASE_URL` points to a dedicated test database; GitHub Actions provides one in an isolated service container.

To run browser tests, install Chromium once with `npx playwright install chromium`, then run `npm run test:e2e`. The tests start isolated host and remote servers on ports 15173 and 14174; the inventory browser test mocks the API. GitHub Actions also runs npm dependency auditing and GitHub CodeQL scanning. These checks do not replace testing against a real PostgreSQL server or a security review.

### Microfrontend boundary

The TanStack Router shell owns navigation and loads `form_designer/mount` at `/forms`. The remote is built and versioned separately, exposes a `mount(element)` function, and returns a cleanup function; React is isolated in each root. The shell supplies the current shared visual styles. Other pages are still shell components, not independent microfrontends. The remote URL is fixed at **host build time** via `FORM_DESIGNER_REMOTE_URL` and defaults to `http://localhost:4174/remoteEntry.js`. For any hosted deployment, build the host with an HTTPS remote URL, serve the remote assets with CORS allowing the host origin, and configure SPA route fallback and the API proxy. No deployment configuration is provided yet.

To start the optional database lab containers:

```powershell
docker compose --profile data-lab up -d
```

The sample database credentials in Compose are for local development only. Replace them with managed secrets before using any container outside a local machine.

## Showcase map

| Area | Demonstration |
| --- | --- |
| Portfolio | Resume profile, projects, experience, and skill map |
| Form Designer | Federated remote with React Hook Form-driven field configuration and live form preview |
| Inventory | AG Grid backed by NestJS/Fastify REST; GraphQL query available at `/graphql` |
| Architecture Lab | Microfrontend boundaries, React Router compatibility example, Express, cloud adapters, and database options |

Azure and AWS adapters are examples for local development. Deployment is intentionally deferred; no cloud credentials or infrastructure are required to run the app.

This is a local development showcase, **not production-ready**: the inventory API has no authentication or authorization, and the sample credentials and optional database containers must not be exposed publicly.
