# Nidfolio

Portfolio SaaS for students. **`docs/spec.md` is the reference** (pages, template contract, security): read it before any change, and update it when the contract gains a field. `docs/schema/002-*` and `004-*` are for the v2, which starts once every current ticket is done (`docs/roadmap-v2.md`), and `003-*` for the v3: never apply these files, each change will get its own migration.

## Commands

- `pnpm install`, `pnpm run env:init`, `docker compose up -d --wait`
- `pnpm --filter backend migration:run`, `pnpm --filter backend seed:demo`
- `pnpm run back:dev` (port 3000), `pnpm run front:dev` (port 5173)
- `pnpm run lint`, `pnpm run test`, `pnpm run test:e2e` (needs Docker), `pnpm run build`
- One file: `pnpm --filter backend exec vitest run <file>`

## Architecture

One NestJS process serves three origins, chosen from the `Host` header: application (`/api`), portfolios (`SITE_ORIGIN`), playable projects (`<public_id>.PROJECTS_ORIGIN`). An unknown host gets a 404.

- `backend/src/<domain>/`: controller → service → `persistence/` port, with a `typeorm.*.repository.ts` adapter injected by a string token.
- `backend/platform/`: interactive components, scripts, fonts and icons shared by every template.
- `templates/<slug>/`: Liquid, CSS, `theme.json`.
- `frontend/`: dashboard only.
- One domain is enough: `PROJECTS_ORIGIN` may equal `SITE_ORIGIN`.
- Playable projects run strangers' code: they are isolated by their headers and an opaque-origin sandbox (never `allow-same-origin`), see `docs/spec.md`.

## Conventions

- Backend is ESM: relative imports end in `.js`. Give every `@Column` an explicit `type`.
- No code comments. Error messages, code, README and changelog in English.
- Database changes go through a migration with a `down`, one query per statement, SQL in `String.raw`.
- The product name and domains come from `APP_NAME`, `APP_ORIGIN`, `SITE_ORIGIN`, `PROJECTS_ORIGIN`. Never hard-code them.
- Templates: no JavaScript, no `on…` or `style` attribute, no external resource, no `raw` filter. A missing value is added to the contract for all templates, never as an exception for one.
- Tests: `*.spec.ts` next to the code, `*.e2e-spec.ts` in `backend/test/` on real MariaDB and storage. 2 workers at most.
- Work on `dev` or a branch from it, one commit per ticket: `FOLIO-<n> <summary>`, with the version bump in every `package.json` and a `CHANGELOG.md` section.
- Versions are `<version>.<plan>.<ticket>`: patch +1 per ticket. The version and plan numbers change only when the user says so.

## graphify

Only if `graphify-out/` exists. It is a local knowledge graph, never committed: ticket worktrees get their own copy, CI and fresh clones do not have it, so work normally there.

- Before searching the code, run `graphify query "<question>"`. Use `graphify path "<A>" "<B>"` for a relation and `graphify explain "<concept>"` for one concept.
- After changing code, run `graphify update .`.
- The graph does not link Liquid files and does not contain CSS or SQL: search those directly.
