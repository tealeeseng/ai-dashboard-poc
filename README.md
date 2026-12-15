# dashboard-poc

Vue 3 dashboard for the UCI student performance dataset, with a standalone CopilotKit copilot backed by Postgres.

## Prerequisites

Docker with Compose, Node.js 20.19+ (or 22.13+), pnpm.

## Run

```sh
docker compose up -d --wait
cp .env.example .env.local        # fill in OPENAI_API_KEY
pnpm install
pnpm dev
```

Open http://localhost:5173.

| Route | Page |
|---|---|
| `/` | Main dashboard: filters, KPIs, cross-tab explorer, fixed charts |
| `/ask` | Standalone copilot with a live dashboard section |

`pnpm dev` runs Vite on `:5173` and the Node/CopilotKit runtime on `:8200`. Vite proxies `/api` to the runtime, so the browser uses one origin. Both routes work on direct load under Vite's SPA fallback.

## What each page does

**Dashboard (`/`)** — Filters the cohort by school, sex, and support program. Shows four KPIs, grade distribution, study-time averages, school × sex averages, a study-time × support heatmap, and the cross-tab explorer. The explorer groups by any of 23 dimensions and shows a ranked bar view, a pass-rate/grade bubble view, and a G1→G2→G3 trajectory. Every chart has an expandable semantic data table; axes fit the current groups and state when they are zoomed.

**Ask the data (`/ask`)** — Chat on the left, live dashboard on the right. The copilot calls `set_dashboard_filters` for cohort filters and `set_dashboard_analysis` to change the grouping dimension or measure. The live KPIs, controls, and three requested-chart views update before the answer streams. The live view also has manual filters and explorer controls. Its state is independent of the main dashboard. Worksheet field lists, labels, and request validation are derived at runtime from `GET /api/schema`, so added or renamed columns appear after reload without editing the client or server allowlists.

CopilotKit and its chat surface are lazy-loaded with the `/ask` route, so the main dashboard does not download them until you navigate.

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgresql://dashboard:dashboard@localhost:5432/dashboard` | Postgres connection |
| `TABLE_NAME` | `maths` | Table introspected by `GET /api/schema` and queried by the worksheet API |
| `PORT` | `8200` | Runtime server port |
| `OPENAI_BASE_URL` | unset | OpenAI-compatible endpoint; non-OpenAI hosts use Chat Completions |
| `OPENAI_API_KEY` | unset | Model credential, read only by the runtime server |
| `COPILOT_MODEL` | `openai:gpt-6-luna` | Model specifier; `.env.example` uses `openai:deepseek/deepseek-v4-flash` |
| `VITE_COPILOT_RUNTIME_URL` | `/api/copilotkit` | Browser-facing runtime URL |

## Data API

```
GET /api/schema
GET /api/dashboard?school=all&sex=all&support=all&dimension=studytime&measure=avgG3
```

`GET /api/schema` introspects `information_schema.columns` for `TABLE_NAME` and returns the table name plus each column's name, Postgres data type, coarse kind (`text`, `num`, `bool`), nullability, and ordinal position. The `/ask` worksheet fetches this once before mounting and validates every requested dimension, filter field, and numeric field against the live catalog; identifiers are quoted, and values remain bound parameters.

The dashboard response contains filters, KPIs, cross-tab rows, grade distribution, study-time and school × sex averages, and the heatmap. Unknown dimensions and measures return HTTP 400; `/api/dashboard` remains validated against its closed allowlist. The model cannot run arbitrary SQL.

## Layout

| Path | Role |
|---|---|
| `src/router.ts` | `/` and `/ask` routes, page titles |
| `src/views/DashboardView.vue` | Dashboard hero and page composition |
| `src/views/AskView.vue` | CopilotKit provider for the standalone page |
| `src/components/AskWorkspace.vue` | Agent tools, chat, live dashboard |
| `src/components/Dashboard.vue` | Filters, KPIs, explorer, fixed charts |
| `src/components/AnalysisExplorer.vue` | Cross-tab controls, three chart views, data table |
| `src/lib/dashboard.ts` | Filter, dimension, measure, and response contract |
| `src/lib/schema.ts` | Shared table schema contract, field derivation, and label fallbacks |
| `src/lib/scale.ts` | Adaptive axis domains and ticks |
| `src/composables/useTableSchema.ts` | Fetches `/api/schema` and exposes live worksheet fields |
| `server/schema.ts` | Postgres catalog introspection for `GET /api/schema` |
| `server/queries.ts` | Parameterized Postgres aggregates and cross-tabs |
| `server/server.ts` | `/api/schema`, `/api/dashboard`, `/api/worksheet`, plus the CopilotKit runtime |
| `db/init/` | Table schema and CSV load used by Compose |

## Checks

```sh
pnpm typecheck
pnpm build
```

## Data

`Maths.csv` loads into `maths` on first boot: 397 rows, 33 columns. Init scripts run only on an empty volume.

```sh
docker compose down -v && docker compose up -d --wait   # re-run init
```

Or reload in place:

```sh
docker compose exec postgres psql -U dashboard -d dashboard \
  -c 'truncate maths' -f /docker-entrypoint-initdb.d/002_load.sql
```
