# Nidfolio

Multi-page portfolios for computer science students. The content is filled in once, the template can be swapped at any time, and web projects are playable inside the page.

The product rules, the template contract and the security rules are in [docs/spec.md](docs/spec.md).

## Requirements

Node 24, pnpm (version pinned in `package.json`) and Docker.

## Run the demo

```bash
pnpm install
pnpm run env:init
docker compose up -d --wait
pnpm --filter backend migration:run
pnpm --filter backend seed:demo
pnpm run back:dev
```

| Page | Address |
|---|---|
| Real portfolio, Signature template | http://site.localhost:3000/firedrox |
| Fictional portfolio, Minimal template | http://site.localhost:3000/demo |
| Same content, other template (outside production) | http://site.localhost:3000/firedrox?template=minimal |
| API health | http://localhost:3000/api/health |

`pnpm run front:dev` starts the React application on http://localhost:5173. It only checks the API for now.

`*.localhost` resolves to the local machine in Chrome, Edge and Firefox without any setup.

## Checks

```bash
pnpm run lint
pnpm run test
pnpm run test:e2e
pnpm run build
```

The e2e tests need the Docker Compose services. They use their own `<DB_DATABASE>_test` database and `<MINIO_BUCKET>-test` bucket.

## Structure

- `backend/`: NestJS API, portfolio rendering and playable projects.
- `frontend/`: React application (dashboard only, never the portfolios).
- `templates/`: one folder per portfolio template, Liquid and CSS only.
- `docs/`: specification, schema and roadmap.
