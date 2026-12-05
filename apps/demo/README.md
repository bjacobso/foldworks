# Foldworks demo

A browser-only demo app built with Effect UI, StyleX, and Vite. The homepage
introduces the Foldworks package family, shows a live component composition,
and explains the boundary between UI components and application primitives.
Use the sidebar to move between every package showcase, including the interactive
local change-request reference at `/diff-viewer`.

Effect UI's bidirectional router owns navigational state. The project overview
lives at `/`; demos live at `/ui-kit`, `/editor`, `/codebase`, `/data-table`, `/data-grid`, `/query-builder`,
`/form-builder`, `/workflow`, `/pdf-annotator`, `/agent`, `/outliner`, `/code-editor`,
`/workbench`, and `/statechart`. Workflow orientation and the
form's example and Editor/Preview mode live in query parameters so those states
can be linked, reloaded, and traversed with browser history. Transient selections,
drag state, column widths, and in-progress document edits remain in the
application model.

The toolbar separates theme from appearance. Shadcn, Palantir Blueprint,
Microsoft Office, Google, Apple, and Shopify Polaris 2 presets can each use
System, Light, or Dark appearance. The expanded presets exercise palette,
typography, corner shape, badge treatment, and elevation. Both choices are
persisted locally and applied to the document root before the stylesheet loads
to avoid a theme flash; System appearance also responds live when the operating
system preference changes. Shared surface, text, status, selection, and
drop-target tokens keep every demo consistent across the theme matrix.

Workflow and form documents autosave to local storage. Each form example keeps
an independent draft, while the workflow keeps its own persisted document.
Both editors expose validated, versioned JSON import/export and bounded
undo/redo history with `Cmd/Ctrl+Z` and `Cmd/Ctrl+Shift+Z` shortcuts.
Consecutive edits to the same text property coalesce into a single history
step; structural operations such as add, delete, move, reset, and import remain
individual steps. Transient selection, drag, dialog, route, and preview-answer
state is intentionally excluded from history and persistence.

Reusable flow operations, layout, and drag interaction live in the private
`@foldworks/workflow` workspace package. This application registers the
available node types, their factories, dimensions, palette metadata, and views.

The private `@foldworks/data-grid` workspace package provides a typed,
headless table model and an Effect UI DOM view. The demo supplies 120 rows, column
configuration, and custom employee and status cell renderers.

The `@foldworks/data-table` demo is deliberately resource-first: one compact
row per person, semantic table markup, links into a route-driven detail panel,
sorting, search, bulk selection, density, and pinned identity/actions columns.
It owns no spreadsheet editing state; that richer interaction model remains in
`@foldworks/data-grid`.

Features include:

- nested Then, Else, and dynamic Switch flows;
- dragging registered types into any valid nested flow location;
- moving complete branch subtrees while rejecting recursive self-drops;
- a dotted placeholder for the complete source subtree and highlighted
  destination control;
- animated rebalancing after insertions, moves, resizing, and deletion;
- an Effect UI dialog sheet for node settings;
- keyboard drag and drop with accessible announcements.
- undo/redo for node changes and structural edits;
- autosave plus validated workflow JSON import/export.

The data grid currently demonstrates:

- typed application-owned rows and column definitions;
- an Excel-like worksheet shell with sticky row numbers, a live A1-style value
  bar, compact 34px rows, and single-line cells;
- custom cell rendering and numeric/text sorting;
- sticky headers and horizontal/vertical scrolling;
- rectangular keyboard selection with Shift+Arrow and validated TSV copy/paste;
- measured row virtualization with overscan and absolute accessible indices;
- accessible column ordering with stable column state;
- start/end pinned columns across horizontal scrolling;
- resizable columns with a double-click reset.

The form builder demonstrates a section-first, multi-actor document model:

- simple, actor-handoff, and complex example forms;
- Employee → Employer → Employee and Employee → Authorized representative →
  Employer → Employee journeys;
- adding and configuring registered field types;
- moving sections, pages, and fields, including fields between pages;
- an inline editor canvas backed by the same field renderers as preview;
- actor-specific and full-journey preview modes with answers and tracked
  Markdown content views.
- undo/redo for field configuration and structural edits;
- independent autosaved drafts plus validated form JSON import/export.

The UI component showcase demonstrates every `@foldworks/ui` primitive:

- declarative, theme-aware Lucide icons rendered through Effect UI;
- all button intents, sizes, and disabled states;
- badges across neutral, success, warning, danger, and information tones;
- inputs, textareas, native selects, compact density, and disabled controls;
- segmented controls and compact toolbar selects;
- panel, row, stack, and toolbar composition;
- the shared semantic color tokens used by the demos.
- all 61 current shadcn-equivalent component families, including controlled
  overlays, menus, navigation, tables, charts, calendars, and message views.

The agent playground at `/agent` demonstrates the provider-neutral
`@foldworks/agent` conversation runtime with real incremental Effect streams,
tool input and result states, an
inline allow/deny permission checkpoint, model selection, and a multiline
composer. Its model responses and tool results are deterministic local fixtures:
the demo does not call a provider, use an API key, execute a command, or change a
file. The normalized event protocol can later accept AI SDK UI message chunks or
Effect AI `LanguageModel.streamText` parts without changing the package reducer
or application view.

From the repository root:

```sh
pnpm install
pnpm dev
```

Use `pnpm test`, `pnpm typecheck`, and `pnpm build` to verify the example. Run
`pnpm test:e2e` for the Vitest + Playwright interaction suite and screenshots in
`apps/demo/test-results/demo`.

The component visual suite compares every fixture in Polaris light and dark
mode against reviewed PNG baselines. Before each fixture capture, the test hides
the other catalog sections and panels from layout while preserving the fixture's
grid width. Its position and text rasterization therefore cannot change when
another fixture gains a fractional height. The coverage, copy, dialog, and
dropdown tests still use the full page.

Run `pnpm test:visual` from the repository root to validate the images. Generate
approved baselines on Ubuntu 24.04, the CI runner used for screenshot comparison;
system font fallbacks can render differently elsewhere. For an intentional visual
change, push the branch and download CI's `visual-test-report` artifact with
`gh run download <run-id> -n visual-test-report`. Inspect each `*-diff.png` in
`test-results/visual`, then copy the matching `*-actual.png` into
`apps/demo/visual/__screenshots__/polaris-<mode>/<fixture>.png`. Re-run CI to
confirm the reviewed baselines. `pnpm test:visual:update` is suitable only when
running on the same Ubuntu 24.04 renderer as CI.

The browser suite discovers the package catalog rendered on the homepage and
captures every linked showcase as `site-docs-<package>.png`. This provides a
consistent screenshot set for the site documentation and fails when the catalog
changes without corresponding screenshot coverage.

## Workers reference workspace

Open `/workbench` for the complete inspect → explain → propose → preview →
apply → history loop. Changes and audit entries are saved in browser storage.
The adapter uses illustrative local rules; it does not connect to Triplex.
See [the reference guide and screenshots](../../docs/workbench/README.md) for
behavior, architecture, and the focused end-to-end test command.

## Workbench primitives in the demos

The [language workbench guide](../../docs/language-workbench.md) describes the
generic contracts. Try them in these existing pages:

- `/outliner`: hover or complete a mention, fill a placeholder, or fold
  Chapters or Volunteer day to use its checklist summary. The quoted principles
  are read only, and moving a row into a completed item is refused.
- `/code-editor`: choose **Environment file** for host-supplied highlighting,
  diagnostics, hover, and completion. Choose a setting in the navigator to
  highlight its definition and uses; Ctrl+Space requests suggestions.
- `/agent`: review a proposed tree edit in a permission checkpoint with Accept
  and Discard actions.
- `/workbench`: open a worker's **Record** tab, expand nested branches, and load
  another page of shifts. Saved changes appear in the record's history.
- `/statechart`: enter **Simulate** and replay a sample or recorded run. Select
  a step or use Previous, Next, and arrow keys to see the active states at that
  point; Escape returns to the live simulation.

The `/ui-kit` Desktop workspace demonstrates shared keyboard commands, measured
breadcrumb/action rows, inline editing, token entry, a nested inspector, context
menus, modal variants and a controlled date input. See
[the integration guide](../../packages/ui/docs/desktop.md).

## Local change-request reference

`/diff-viewer` implements edit → diff → change request → pending line comments →
suggestions → checks → approve → merge → history. It has two synthetic JSON
configuration files validated by Effect schemas. All transport, identity,
persistence and policy are local demo host code; there is no external repository
or Git provider integration.

Change checkout to true and rollout to 100 in CodeEditor (a string for checkout
shows a schema diagnostic). Open the request and switch to the local reviewer.
Comment on new line 4, then select new lines 3–4 and suggest:

```json
  "rollout": 25,
  "reviewedBy": "Local reviewer"
```

Submit Request changes, switch to author and apply the suggestion. Its thread
is reanchored to the replacement revision; the old note discussion is outdated.
Approve as the reviewer, switch back to author, then merge. Local history,
comments, source text, review drafts and viewed files survive reload. Approval
only counts while its captured configuration text matches the working files. The example policy excludes outdated threads from
blocking requirements. Failed storage writes report an error and retain the
current in-memory session; this adapter has no multi-tab concurrency control.

Keyboard users activate a gutter with Enter, extend an existing selection with
Shift+Arrow, save with Mod+Enter, and close with Escape to return to the gutter.
Closing retains drafts for the same anchor and revision. Thread lists use one
tab stop with Arrow/Home/End and Enter to reveal an anchor. Changed-file trees
use Space for viewed state. The reference includes local dark appearance and a
single-column narrow layout.

Run the focused scenario with:

```sh
pnpm --filter @foldworks/demo exec vitest run --config vitest.e2e.config.ts -t 'change request reference'
```

`pnpm test:e2e` also runs it. Documentation screenshots (animations disabled, not
pixel comparisons) are saved under `.context/demo-screenshots/change-request-*.png`.
Reset simulation clears this example's saved state.
