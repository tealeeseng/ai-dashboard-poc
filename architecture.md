# Application Architecture (`dashboard-poc`)

`dashboard-poc` is a full-stack Vue 3 + Node.js + PostgreSQL analytics application built around the UCI Student Performance (`maths`) dataset (397 rows, 33 columns). It provides two complementary surfaces over a single backend and database:

- **`/` (Dashboard)**: A curated executive dashboard with fixed cohort charts and an interactive cross-tab explorer.
- **`/ask` (Workbook & Worksheet)**: A multi-sheet interactive authoring environment with 13 dynamic chart geometries, 2D breakdowns, schema-driven any-column filtering, a live Data Source inspector, a multi-chart Dashboard composer, and a CopilotKit AI `Conversation` pane that configures worksheets and dashboards on demand.

---

## Layered Architecture Overview

```mermaid
flowchart TB
  subgraph L1["Layer 1: Presentation & Routing (Vue 3)"]
    Router["src/router.ts (/ & lazy /ask)"]
    DashView["DashboardView.vue + Dashboard.vue"]
    AskShell["AskView.vue + AskWorkspace.vue"]
    WSComps["src/components/worksheet/* (11 components)"]
    SVG["DynamicChart.vue + fixed SVG charts"]
  end

  subgraph L2["Layer 2: Client State, Caching & AI Bridge"]
    DashComp["useDashboardData.ts"]
    WSComp["useWorksheetData.ts"]
    SchemaComp["useTableSchema.ts (GET /api/schema)"]
    UndoCache["Multi-sheet state, query cache, Undo/Redo"]
    AgentBridge["CopilotKitProvider + useAgentContext + useFrontendTool"]
  end

  subgraph L3["Layer 3: Shared Domain Contracts & Geometry Engine"]
    DashLib["src/lib/dashboard.ts (Zod schemas, 29 dimensions)"]
    WSLib["src/lib/worksheet.ts (13 chart types, 9 measures, runtime fields)"]
    SchemaLib["src/lib/schema.ts (TableSchema, deriveTableFields)"]
    Engine["src/lib/chartEngine.ts + scale.ts + format.ts"]
  end

  subgraph L4["Layer 4: Transport, Proxy & HTTP/AI Runtime (Node.js)"]
    Proxy["vite.config.ts (/api -> localhost:8200)"]
    Server["server/server.ts (GET /api/schema, /api/dashboard, POST /api/worksheet, /api/copilotkit/*)"]
    Runtime["CopilotRuntime + BuiltInAgent (server/prompt.ts)"]
  end

  subgraph L5["Layer 5: Safe Parameterized Query & Analytics Layer"]
    Pool["server/db.ts (pg Pool)"]
    SchemaQ["server/schema.ts (getTableSchema)"]
    DashQ["server/queries.ts (getDashboardData)"]
    WSQ["server/worksheetQueries.ts (getWorksheetData + OLS regression)"]
  end

  subgraph L6["Layer 6: Data Storage & Provisioning"]
    PG["PostgreSQL 17 (docker-compose.yml)"]
    Init["db/init/001_schema.sql + 002_load.sql + Maths.csv"]
  end

  Router --> DashView
  Router --> AskShell
  AskShell --> WSComps
  WSComps --> SVG
  DashView --> DashComp
  AskShell --> WSComp
  AskShell --> SchemaComp
  AskShell --> UndoCache
  AskShell --> AgentBridge

  DashComp --> DashLib
  WSComp --> WSLib
  WSComp --> SchemaLib
  SchemaComp --> SchemaLib
  SVG --> Engine

  DashComp -->|GET /api/dashboard| Proxy
  WSComp -->|POST /api/worksheet| Proxy
  SchemaComp -->|GET /api/schema| Proxy
  AgentBridge -->|/api/copilotkit| Proxy
  Proxy --> Server
  Server --> Runtime
  Server --> SchemaQ
  Server --> DashQ
  Server --> WSQ
  SchemaQ --> Pool
  DashQ --> Pool
  WSQ --> Pool
  Pool --> PG
  Init -.->|first-boot seed| PG
```

---

## Architecture Layers

### Layer 1: Presentation & Routing (`src/main.ts`, `src/router.ts`, `src/views/`, `src/components/`)

| Module | Responsibility |
|---|---|
| `src/main.ts`, `src/App.vue` | Mounts Vue 3 + `vue-router`. `App.vue` switches `.app-shell` into `.is-workbook-shell` when `route.name === "ask"` so `/ask` spans the full viewport while `/` preserves the editorial max-width layout. |
| `src/router.ts` | Defines `/` (`DashboardView`) and lazy-loads `/ask` (`AskView`) so `@copilotkit/vue/v2` and worksheet dependencies are not downloaded on initial `/` load. |
| `src/views/DashboardView.vue`, `src/components/Dashboard.vue` | Main dashboard: cohort `FilterBar`, `KpiGrid`, fixed visualizations (`BarList`, `HeatmapGrid`, `SlopeChart`), and `AnalysisExplorer` (bars, bubble, slope + table). |
| `src/views/AskView.vue`, `src/components/AskWorkspace.vue` | Fetches `GET /api/schema` via `useTableSchema` before mounting: shows loading/error/retry state while the schema is unavailable, then wraps `AskWorkspace` in `<CopilotKitProvider>` and assembles the single-window workbook shell. |
| `src/components/worksheet/*` | Modular workbook chrome and 4-zone worksheet UI (see below). |
| `src/styles.css` | Global CSS custom properties (light/dark themes, workbook `--tb-*` tokens, 8-color categorical palette `--tb-cat-1..8`, responsive breakpoints, presentation mode). |

#### Workbook Component Hierarchy (`src/components/worksheet/`)

1. **Top Chrome**: `WorkbookMenuBar.vue` (`role="menubar"` with `Worksheet` & `Help` menus, roving tabindex, keyboard navigation) and `WorkbookToolbar.vue` (`role="toolbar"` with Undo/Redo, Refresh, Clear, New Sheet, Swap, Sort Desc/Asc, Labels, Fit mode, Side Bar, Present, Conversation toggle, and `ShowMePanel.vue` popover gallery).
2. **Zone 1 — Side Bar (`DataPane.vue`)**: `Data` | `Analytics` tabs; field search; live Dimensions derived from `GET /api/schema` with `Abc`/`#`/`T|F` kind badges (33 columns for `maths`) and 9 fixed semantic Measures (`#`) with click and HTML5 drag-and-drop (`application/x-worksheet-field`); Parameters preview; and Analytics toggles (Average Line, Pass Reference, Trend Line $R^2$, Totals, Quick Chart Presets).
3. **Zone 2 — Cards Column (`CardsColumn.vue`)**: `Pages` (slice playback by School or Sex), `Filters` (cohort filters and dynamic field filter chips sourced from the live schema), and `Marks` (13-chart selector, Color/Split breakdown selector, context-sensitive options like `100% Normalized`, `Donut ring`, `G1→G2→G3 slope`, `Student`/`Group` granularity, and encoding tiles).
4. **Zone 3 — Shelves & View Canvas (`ShelvesBar.vue`, `WorksheetCanvas.vue`, `DynamicChart.vue`)**: `Columns`, `Rows`, and `Split` drop-target shelves above the canvas; `DynamicChart.vue` renders all 12 concrete SVG/table chart geometries (`bar`, `stacked-bar`, `line`, `area`, `scatter`, `pie`, `heatmap`, `treemap`, `histogram`, `boxplot`, `lollipop`, `text`).
5. **Zone 4 — Right Tabbed Panel (inside `AskWorkspace.vue`)**: `Conversation` tab (`CopilotChat`, kept mounted with `hidden` on its tabpanel wrapper so chat state persists across tab switches) and `Cards` tab (Color Legend, `FilterBar`, any-column `Field Filters` builder, and `Top N` / `Pass threshold` / `Histogram bins` parameters).
6. **Bottom Chrome & Alternate Modes**: `SheetTabs.vue` (`Data Source | Worksheet 1 … +▭ | Dashboard`), `StatusBar.vue` (live mark count, rows × columns, aggregate summary), and `DataSourceView.vue` (logical layer diagram + live Metadata for all introspected columns plus the 9 measures — 42 fields for `maths` — and the Aggregate Preview grid).

---

### Layer 2: Client State, Caching & AI Agent Bridge

- **Dashboard Data Composable (`src/composables/useDashboardData.ts`)**: Drives `/` via `GET /api/dashboard` using `AbortController` and a monotonic `requestId` guard to discard stale responses.
- **Worksheet Data Composable (`src/composables/useWorksheetData.ts`)**: Exposes `fetchWorksheetData` and `useWorksheetData()` calling `POST /api/worksheet` with `AbortController` + `requestId` cancellation.
- **Table Schema Composable (`src/composables/useTableSchema.ts`)**: Fetches `GET /api/schema` once per `/ask` page load, parses the live column catalog with `tableSchemaSchema`, and derives dimensions, numeric fields, filter fields, kinds, and labels shared with the server contract. `useTableSchema()` gates the workspace; `useTableFields()` supplies loaded fields to worksheet components. Added or dropped columns appear after a page reload.
- **Multi-Worksheet State & History (`src/components/AskWorkspace.vue`)**:
  - Maintains `worksheets: WorksheetConfig[]`, per-sheet `sheetDataCache`, `sheetQuerySigCache` (avoids redundant fetches when only client-side visual options such as `showLabels`, `sort`, `topN`, `swapped`, or `colorEncoding` change), and per-sheet `undoStacks` / `redoStacks` (max 20 entries, bound to `Ctrl/Cmd+Z` and `Ctrl/Cmd+Shift+Z`).
  - Composes all populated sheets simultaneously inside the `Dashboard` sheet tab.
- **CopilotKit AI Bridge (`src/components/AskWorkspace.vue`)**:
  - `useAgentContext`: Publishes active worksheet config, all worksheet summaries, KPIs, `groups`, `breakdownSeries`, scatter/histogram/boxplot summaries, and the live table name, field lists, labels, kinds, and chart enums.
  - `useFrontendTool`: Exposes four client-side tools invoked by the agent during a chat turn; tool Zod schemas use enums built from the loaded schema:
    1. `configure_worksheet`: Sets any combination of the 13 `chartType`s, live `dimension`s (33 for `maths`), `breakdown`, 9 `measure`s, `xField`/`yField`/`metricField`, `granularity`, `bins`, cohort & `fieldFilters` across all live columns, sorting, swapping, reference/trend lines, `topN`, `title`, `newSheet`, or `reset`.
    2. `build_multi_chart_view`: Creates 2–4 complementary worksheets, executes their `POST /api/worksheet` queries in parallel via `Promise.all`, caches the results, and switches to the `Dashboard` tab.
    3. `set_dashboard_filters` / `set_dashboard_analysis`: Quick helpers for cohort filters and dimension/measure updates.

---

### Layer 3: Shared Domain Contracts & Chart Geometry Engine (`src/lib/`)

A key invariant of this codebase is that **`src/lib/dashboard.ts`, `src/lib/worksheet.ts`, and `src/lib/schema.ts` are imported by both the Vite client and the Node.js server** (using relative imports between `src/lib/*` files so `server/tsconfig.json` compiles them without Vite's `@/` alias):

| File | Purpose |
|---|---|
| `src/lib/dashboard.ts` | Zod schemas and labels for cohort `filtersSchema` (`school`, `sex`, `support`), 29 `dimensionSchema` values, 6 base `measureSchema` values, and `DashboardData` response types. |
| `src/lib/worksheet.ts` | Zod schemas and contracts for 13 `markTypeSchema` chart types, 9 `worksheetMeasureSchema` measures, `fieldFilterSchema` operators (`eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`), runtime-named `WorksheetConfig` fields, `resolveAutoChartType()`, `WorksheetQueryRequest`/`Response`, and all `worksheet/*.vue` prop/emit interfaces. |
| `src/lib/schema.ts` | Shared `TableSchema` contract, `deriveTableFields()` derivation, `TableFields` roles (`dimensions`, `numericFields`, `filterFields`, kinds, labels), and label fallback/humanization helpers. |
| `src/lib/chartEngine.ts` | Pure geometry and formatting helpers: `niceDomain()`, `niceTicks()`, `squarifyTreemap()`, `pieArcPath()`, `SERIES_COLORS`, `truncateLabel()`, and `formatFilterChip()`. |
| `src/lib/scale.ts`, `src/lib/format.ts`, `src/lib/charts.ts` | Adaptive axis domain fitting (`fitDomain`, `ticksFor`), number/percentage/measure formatters (`formatWorksheetMeasureValue`), and bar chart types. |

---

### Layer 4: Transport, Dev Proxy & HTTP/AI Runtime (`vite.config.ts`, `server/`)

- **Single-Origin Proxy (`vite.config.ts`)**: Both `vite` (`:5173`) and `vite preview` (`:4173`) proxy `/api/*` to `http://localhost:8200`, keeping the browser single-origin and avoiding CORS configuration.
- **Bootstrap Ordering (`server/index.ts`, `server/env.ts`)**: `loadEnv()` loads `.env.local` and `.env` **before** dynamically importing `server/server.ts`, ensuring `DATABASE_URL`, `TABLE_NAME`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, and `COPILOT_MODEL` are populated before module initialization.
- **HTTP & Copilot Runtime (`server/server.ts`, `server/prompt.ts`)**:
  - `CopilotRuntime` + `BuiltInAgent` (`maxSteps: 4`) mounted at `/api/copilotkit` via `createCopilotNodeListener`; the system prompt is built at startup from the introspected schema via `buildSystemPrompt(fields)` (with a generic fallback if introspection fails), while live field lists are also sent in the client `useAgentContext`.
  - `GET /api/schema` returns the introspected columns for `TABLE_NAME` (default `maths`) from `server/schema.ts`; GET-only, returning 404 when the table is missing.
  - `GET /api/dashboard` validated with `dashboardQuerySchema`.
  - `POST /api/worksheet` with a 64 KB JSON body cap, validated per request against the introspected catalog with `buildWorksheetQueryRequestSchema(fields)`; omitted fields default to the existing dataset choices when present, otherwise the first available schema field.
  - Unrecognized methods/routes return structured JSON 400/404/405/500 responses.

---

### Layer 5: Safe Parameterized Query & Analytics Layer (`server/db.ts`, `server/schema.ts`, `server/queries.ts`, `server/worksheetQueries.ts`)

No user text or model output is ever interpolated as SQL identifiers or raw SQL:

- **Connection Pool (`server/db.ts`)**: `pg.Pool` (`max: 5`) configured via `DATABASE_URL` (default `postgresql://dashboard:dashboard@localhost:5432/dashboard`).
- **Fixed Dashboard Queries (`server/queries.ts`)**: `getDashboardData()` runs 6 parallel SQL queries (KPIs, grade distribution bands, study-time averages, school × sex averages, dynamic 1D `analysis` cross-tab, and study-time × support heatmap) using allowlisted `DIMENSION_COLUMNS` and `$1..$N` parameter binding.
- **Schema Introspection (`server/schema.ts`)**: `getTableSchema()` runs on each `/api/schema` and `/api/worksheet` request (no server-side cache), queries `information_schema.columns` with a bound table name (`TABLE_NAME`, default `maths`) in the current schema, maps Postgres types to `text`/`num`/`bool`, validates the response with `tableSchemaSchema`, and provides `quoteIdentifier()` for catalog-derived identifiers.
- **Dynamic Worksheet Queries (`server/worksheetQueries.ts`)**:
  - `buildWorksheetQueryRequestSchema(fields)` validates requested dimensions, numeric fields, and filter fields against the live catalog; semantic measures remain a closed enum.
  - `buildDynamicWhere()` validates operators and coerces filter values safely into `$1..$N` parameters.
  - `getWorksheetData(req, fields)` builds a quoted identifier lookup from `TableFields` and runs parallel SQL queries tailored to the active view; fixed aggregate expressions still reference dataset-semantic columns (`g1`, `g2`, `g3`, `absences`, `failures`):
    - Always computes `kpis` and 1D `groups` (including `percentile_cont(0.5)` for `medianG3`, `avg(failures)`, `sum(absences)`).
    - Computes 2D `matrix` + `breakdownSeries` (`GROUP BY row_key, col_key`) when `breakdown` is set.
    - Computes `histogram` bins (exact integer buckets when span $\le$ `bins`, single-bin guard when `min === max`, or Postgres `width_bucket` with optional `breakdown` slices) when `chartType === "histogram"`.
    - Computes `boxplots` (`min`, `percentile_cont(0.25/0.5/0.75)`, `max`, `avg`, `count`) when `chartType === "boxplot"`.
    - Computes `scatter` points (up to 400 student rows or aggregated group bubbles) and server-side OLS linear regression (`slope`, `intercept`, `r2`) when `chartType === "scatter"`.

---

### Layer 6: Data Storage & Provisioning (`docker-compose.yml`, `db/init/`, `Maths.csv`)

- **Database**: PostgreSQL 17 (`postgres:17-alpine`) defined in `docker-compose.yml` with persistent `pgdata` volume and healthcheck.
- **Schema & Seed**: On an empty volume, `db/init/001_schema.sql` creates the 33-column `maths` table and `db/init/002_load.sql` loads the 397 rows from `Maths.csv` (`COPY maths ... WITH (FORMAT csv, HEADER true)`).

---

## End-to-End Request Flow (AI Worksheet Generation)

```mermaid
sequenceDiagram
  actor User
  participant Chat as Conversation Tab (AskWorkspace.vue)
  participant Runtime as Node Server (/api/copilotkit)
  participant LLM as Configured LLM
  participant Tool as Frontend Tool (configure_worksheet)
  participant API as POST /api/worksheet (worksheetQueries.ts)
  participant PG as PostgreSQL (maths)
  participant Canvas as DynamicChart.vue

  User->>Chat: "Show a box plot of G3 by mother's job"
  Chat->>Runtime: Prompt + useAgentContext state
  Runtime->>LLM: System prompt + context + tool schemas
  LLM-->>Runtime: Tool call: configure_worksheet(chartType="boxplot", dimension="mjob", metricField="g3")
  Runtime-->>Tool: Invoke handler in browser
  Tool->>API: POST /api/worksheet (JSON spec)
  API->>API: Introspect table + Zod validate against live catalog + quote identifiers
  API->>PG: Parameterized SQL (KPIs + groups + percentile_cont IQR)
  PG-->>API: Aggregate & quartile rows
  API-->>Tool: WorksheetQueryResponse
  Tool->>Canvas: Update activeWorksheet + sheetDataCache
  Tool-->>Runtime: Return KPIs & boxplot summary
  Runtime-->>Chat: Stream concise insight grounded in returned numbers
```

---

## Key Architectural Invariants

1. **Catalog-derived Allowlist SQL Safety**: Worksheet dimensions, numeric columns, filter fields, and operators are validated by Zod; semantic measures remain a closed enum. Column identifiers come from the introspected catalog (`server/schema.ts`), are checked against the live request schema, and are quoted before reaching `pg`. The curated `/` dashboard keeps its static `DIMENSION_COLUMNS` allowlist.
2. **Server-Side Secrets**: `OPENAI_API_KEY` and `DATABASE_URL` are read exclusively by the Node runtime (`server/env.ts` → `server/index.ts`) and never exposed in the Vite client bundle.
3. **End-to-End Type Alignment**: `pnpm typecheck` runs both `vue-tsc --noEmit -p tsconfig.json` and `tsc --noEmit -p server/tsconfig.json`, verifying shared contracts in `src/lib/dashboard.ts`, `src/lib/worksheet.ts`, and `src/lib/schema.ts` across client and server simultaneously.
4. **Bundle Isolation**: Lazy-loading `/ask` in `src/router.ts` keeps CopilotKit and worksheet components out of the `/` initial bundle.
5. **Non-Destructive Tab & History State**: `CopilotChat` stays mounted inside the `Conversation` tabpanel when switching to `Cards`, and `AskWorkspace.vue` caches query results and 20-step undo/redo stacks per worksheet tab.
