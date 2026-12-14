# Worksheet UI Structure

The workbook is a single-window shell. The bottom tab strip switches between **four workspace modes**—**Data Source**, **Worksheet**, **Dashboard**, and **Story**—while the initial Start Page handles opening recent workbooks and connecting to data.

---

## 1. Worksheet Workspace (Core Authoring Surface)

A worksheet is divided into a top Menu Bar and Toolbar, **four vertical body zones** (Side Bar, Cards Column, Shelves + View Canvas, and Right Cards Area), and the bottom Sheet Tabs and Status bars.

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Worksheet  Help                                                                              │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ ↶ ↷ │[Save]│ +⊞ │ ‖ │ +▭ │ ⇄ │ ⇅ ⇕ │ ⊞ │ ◧ │ Standard ▼ │ ⛶ │                    [Show Me ▣] │
├──────────────────┬─────────────────┬───────────────────────────────────────┬─────────────────┤
│ Data   Analytics │ Pages           │ Columns  [Category] [Region]          │ Legends / Cards │
│ ──────────────── │  [YEAR(Date)]   ├───────────────────────────────────────┼─────────────────┤
│ ⊞ Superstore  [Q]├─────────────────┤ Rows     [SUM(Sales)]                 │ ● Region        │
│  ▾ Orders        │ Filters         ├───────────────────────────────────────┤   ■ Central     │
│    Abc Category  │  [State]        │ Sales by Category & Region            │   ■ East        │
│    Abc Region    ├─────────────────┤                                       │   ■ South       │
│    Cal OrderDate │ Marks           │  120k ┤         ▇▇                    │   ■ West        │
│  ─────────────── │  [Automatic ▼]  │   80k ┤    ▇▇   ▇▇▇                   │                 │
│    # Sales       │   * Color       │   40k ┤  ▇▇▇▇   ▇▇▇▇                  │ Filter: State   │
│    # Profit      │   ◐ Size        │       └───────────────────────────    │  [☑ (All)]      │
│  ▾ Parameters    │   T Label       │         Furniture   Office   Tech     │                 │
│    [Top N]       │   ⋮ Detail      │                                       │ Parameter       │
│  ▾ Sets          │   ... Tooltip   │                                       │  [Top N: 10]    │
├──────────────────┴─────────────────┴───────────────────────────────────────┴─────────────────┤
│ [Data Source] | [Worksheet 1]  +▭ +▣ +▤ │ ⊞ ◫ ▦                                              │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ 12 marks   1 row by 3 columns   SUM(Sales): 2,297,201                                        │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

### Worksheet Regions

| Region | What it holds & does |
|---|---|
| **Menu bar** | Top-level commands: `Worksheet`, `Help`. |
| **Toolbar** | Global actions: Undo/Redo, Save, New Data Source, Pause/Run Auto-Updates, New Worksheet, Swap Rows & Columns, Sort, Group, Highlight, Show Mark Labels, Fix Axes, Fit (`Standard`, `Fit Width`, `Fit Height`, `Entire View`), Presentation Mode, and the **Show Me** toggle (top right). |
| **Side Bar — `Data` pane** | Lists connected data sources, search bar, tables/folders, **Dimensions** (above the divider), **Measures** (below the divider), **Sets**, and **Parameters**. |
| **Side Bar — `Analytics` pane** | Drag-to-add statistical and reference layers: Constant/Average/Reference Lines, Bands, Distributions, Box Plots, Totals, Trend Lines, Forecasts, and Clusters. |
| **Cards Column — `Pages`** | Steps or animates through slices of the view one value at a time with playback controls. |
| **Cards Column — `Filters`** | Restricts which records enter the view (extract/data-source, context, dimension, measure, and table-calc filters). |
| **Cards Column — `Marks`** | Controls mark geometry (`Automatic`, `Bar`, `Line`, `Area`, `Square`, `Circle`, `Shape`, `Text`, `Map`, `Pie`, `Gantt`, `Density`) and encodings (`Color`, `Size`, `Label`/`Text`, `Detail`, `Tooltip`, plus mark-dependent slots like `Path`, `Shape`, or `Angle`). Dual-axis or multi-measure views spawn **multiple Marks cards** (`All` plus one card per measure). |
| **Shelves (`Columns`, `Rows`)** | Define the x-axis/column headers (`Columns`) and y-axis/row headers (`Rows`) of the view. |
| **View (Canvas)** | Renders the visualization: Sheet Title, Field Labels, Headers, Axes, Panes & Marks, and optional Caption or Summary Card. |
| **Right Cards & `Show Me`** | Houses Legends (Color, Size, Shape), interactive Filter cards, Parameter controls, and Highlighters. Clicking **Show Me** opens a 24-chart suggestion flyout that highlights valid chart types for the selected fields. |
| **Sheet Tabs Bar** | `Data Source` tab on the far left, followed by all Worksheets, creation buttons (`+` worksheet/dashboard/story), and view-mode switchers (Tabs, Filmstrip, Sheet Sorter). |
| **Status Bar** | Live summary of mark count, `rows × columns` dimensions, and aggregate value for the current selection. |

### Pills & Visual Grammar

Fields dragged onto shelves or cards become **pills**. Understanding pill color and decorators explains most of the worksheet's layout behavior:

- **Dimensions vs. Measures (Data pane divider):** Dimensions (above the line) hold qualitative/categorical values that slice or group the view; Measures (below the line) hold quantitative numbers that aggregate by default.
- **Blue = Discrete, Green = Continuous:** Pill color encodes data role *in the view*, not strictly dimension vs. measure:
  - **Blue (Discrete):** Individually distinct values. Produces **headers** on `Columns`/`Rows`, discrete legend items, and categorical color palettes.
  - **Green (Continuous):** Unbroken numeric/date range. Produces **axes** on `Columns`/`Rows` and continuous color gradients.
  - Either dimensions or measures can be toggled between Discrete and Continuous via the pill context menu.
- **Common Pill Decorators:**
  - **Aggregation wrapper:** e.g. `SUM(Sales)`, `AVG(Discount)`, `ATTR(Category)`.
  - **Calendar icon:** Date field; its menu chooses **Date Part** (blue discrete, e.g., `YEAR(Order Date)`) vs. **Date Value / Truncation** (green continuous, e.g., `MONTH(Order Date)` as a timeline).
  - **Table Calculation (`△`):** Indicates a calculation computed over the view's table/partition (`% of Total`, `Running Total`).
  - **Hierarchy (`+` / `-`):** Expands or collapses nested dimensions (e.g., `Category` → `Sub-Category`).
  - **Dual Axis:** Two adjacent green pills merged with a shared flat seam (`][`) overlay two axes in one pane.

---

## 2. Data Source Workspace

Accessed via the far-left `Data Source` tab, this workspace defines how tables connect and how fields are shaped before authoring views.

```
┌──────────────────┬───────────────────────────────────────────────────────────────────────────┐
│ Connections      │ Logical Layer (Relationships)              Live (●)  Extract (○)  Filters │
│  + Add           │   [Orders] ─────── (noodle) ─────── [Returns]                             │
│  Superstore.xlsx │   (Double-click a table to open Physical Layer for Joins & Unions)        │
├──────────────────┼───────────────────────────────────────────────────────────────────────────┤
│ Sheets / Tables  │ Data Preview Grid  (⊞ Grid  |  ≡ Metadata)                                │
│  ⊞ Orders        │  Abc Order ID   │ Cal OrderDate │ Abc Category │ # Sales   │ # Profit     │
│  ⊞ People        │  CA-2023-152156 │ 2023-11-08    │ Furniture    │   261.96  │    41.91     │
│  ⊞ Returns       │  CA-2023-138688 │ 2023-06-12    │ Office Supp. │    14.62  │     6.87     │
│  New Union       │                                                                           │
│  New Custom SQL  │                                                                           │
└──────────────────┴───────────────────────────────────────────────────────────────────────────┘
```

- **Left Pane:** Lists active data connections (`+ Add` for cross-database joins), available tables/sheets, `New Union`, and `New Custom SQL`.
- **Top Canvas (Data Model):** Uses a two-layer model:
  - **Logical Layer (default):** Tables connect via flexible **relationships** ("noodles") that preserve native table granularity until queried in a sheet.
  - **Physical Layer:** Double-clicking a logical table opens classic **joins** (inner, left, right, full outer) and **unions**.
  - Top-right controls switch between **Live** connection and **Extract** (`.hyper`) and apply **Data Source Filters**.
- **Bottom Pane:** Alternates between the **Data Preview Grid** (inspect rows, rename/hide columns, change data types, split, pivot, set aliases) and the **Metadata Grid** (bulk column management).

---

## 3. Dashboard Workspace

A dashboard composes multiple worksheets, interactive controls, and layout objects onto a single canvas.

```
┌──────────────────────┬───────────────────────────────────────────────────────────────────────┐
│ Dashboard  Layout    │  [Title: Executive Sales Overview]                                    │
│ ──────────────────── │ ┌──────────────────────────────────┬────────────────────────────────┐ │
│ Device Preview       │ │ Sheet 1 (Bar Chart)              │ Filter: Region                 │ │
│ Size: Desktop (1000) │ │                                  │ Parameter: Top N               │ │
├──────────────────────┤ │                                  │ Legend: Category               │ │
│ Sheets               │ ├──────────────────────────────────┴────────────────────────────────┤ │
│  [S] Sheet 1         │ │ Sheet 2 (Time Series)                                             │ │
│  [S] Sheet 2         │ │                                                                   │ │
├──────────────────────┤ └───────────────────────────────────────────────────────────────────┘ │
│ Objects              │                                                                       │
│  ▭ Horizontal  ▯ Vert│                                                                       │
│  A Text   □ Image    │                                                                       │
│  @ Web    □ Blank    │                                                                       │
│  ↗ Nav    ⬇ Download │                                                                       │
│  ⚙ Extension         │                                                                       │
├──────────────────────┤                                                                       │
│ (●) Tiled  (○) Float │                                                                       │
└──────────────────────┴───────────────────────────────────────────────────────────────────────┘
```

- **Left Side Bar (`Dashboard` tab):**
  - **Device Preview:** Configures responsive layouts (`Default`, `Desktop`, `Tablet`, `Phone`).
  - **Size:** Sets `Fixed size`, `Range`, or `Automatic`.
  - **Sheets:** Lists all worksheets available to drag onto the canvas.
  - **Objects:** `Horizontal` and `Vertical` layout containers, `Text`, `Image`, `Web Page`, `Blank`, `Navigation`, `Download` (PDF/Image/Crosstab/PowerPoint), and `Extension`.
  - **Tiled vs. Floating toggle:** Controls whether dropped items snap into a non-overlapping grid or float with explicit coordinates.
- **Left Side Bar (`Layout` tab):** Inspects and edits the selected item's **Item Hierarchy** tree, `x`/`y`/`w`/`h` geometry, **Outer/Inner Padding**, **Border**, **Background**, and container options (`Distribute Contents Evenly`).
- **Dashboard Canvas & Actions:** Clicking a sheet's funnel icon enables **Use as Filter**. `Dashboard → Actions…` configures cross-sheet **Filter**, **Highlight**, **Go to URL**, **Go to Sheet**, **Change Parameter**, and **Change Set Values** interactions.

---


