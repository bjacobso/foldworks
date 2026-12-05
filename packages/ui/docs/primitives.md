# Foundational UI primitives

These APIs cover recurring application jobs rather than mirroring another
component catalog. They preserve Foldworks' `view(config, h)` convention,
semantic tokens, and application-owned state.

## Responsive layout

`Layout.Container`, `Layout.Grid`, `Layout.Stack`, and `Layout.Row` accept
mobile-first responsive values with `base`, `sm` (640px), `md` (768px), `lg`
(1024px), and `xl` (1280px) keys. Omitted breakpoint values inherit the nearest
smaller value. Scalars apply from `base` onward. Values respond to the viewport
by default; a query container can make them respond to local inline size.

```ts
Layout.Container.view(
  {
    size: "lg",
    query: true,
    padding: { base: "sm", md: "lg" },
    children: [
      Layout.Grid.view(
        {
          columns: { base: 1, sm: 2, lg: 3 },
          responsiveTo: "container",
          gap: { base: "sm", lg: "xl" },
          children: cards,
        },
        h,
      ),
    ],
  },
  h,
);
```

Grid supports one through twelve explicit columns. Use `minColumnWidth` for an
auto-fitting grid. Stack and Row support responsive `direction` and `gap`, all
flex alignment and distribution modes, wrapping, custom attributes, and StyleX
overrides. Exported `breakpoints`, `containerBreakpoints`, and `contentWidths`
constants let application recipes use the same geometry.

## Semantic content

`Text` separates size, tone, weight, alignment, and truncation from whether the
element is a paragraph, span, or div. `Heading` keeps the semantic `level`
independent from visual `size`. `Link` adds consistent focus treatment and
secure defaults for external links. `VisuallyHidden` provides screen-reader-only
content and an optional focus-revealed skip-link treatment.

## Tags, numbers, and progress

`Tag` can be static, selectable, removable, or both. Selection and removal are
separate buttons so every action has a native accessible target.

`NumberField` renders a labelled native number input with decrement/increment
controls. The exported `normalize` and `stepValue` helpers clamp boundaries and
avoid ordinary decimal stepping drift. The parent owns the numeric value.

`Stepper` renders an ordered journey with current, complete, upcoming, and error
states. It derives statuses from `currentStepId` unless a step overrides its
status. Provide `onSelect` for nonlinear journeys; omit it for read-only progress.

`Stepper` is also the playhead for stepping through a trace, such as the steps
an evaluation took or a workflow run. Render it vertically, one step per
traced event, with what the step did as its `description`; `currentStepId`
marks the current step with `aria-current="step"`, steps before it read as
complete, and `onSelect` jumps to any step. Pair it with Previous and Next
buttons, and show where the current step happened in the views beside it, for
example with an outliner decoration's `tone` or a code editor `highlights`
range. The statechart simulator demo uses this pattern to replay a run,
showing the active states at each transition.
The host handles arrow keys and scrolling the selected step into view. Send
relative Previous and Next messages and resolve the index in `update`, so
rapid clicks advance from the latest state.
`TransactionTimeline` is the better fit for attributed history that is read
rather than replayed.

## Loading feedback

Import `Skeleton`, `Spinner`, and `Loader` from `@foldworks/ui`. Each follows
`view(config, h)` and accepts `attributes`, `sx`, and `slotProps` overrides.
The application owns the loading state and replaces the view when work ends.

`Skeleton.view` reserves space with optional CSS `width` and `height` values.
Its `shape` is `rectangle` (the default, full width and 16px high), `text`
(full width and 1em high), or `circle` (40px square). Set both dimensions for
a different circle size. Skeletons are decorative unless given a `label`.
Use several unlabeled skeletons inside one Loader for a card, list, or panel.

`Spinner.view` accepts `size: "xs" | "sm" | "md" | "lg"` (12, 16, 24, or
32px; default `sm`). It announces `label`, defaulting to “Loading”. Use
`decorative: true` inside an already labeled button or status. Both Skeleton
and Spinner pulse or rotate by default, stop under `prefers-reduced-motion`,
and accept `isAnimated: false` for a static indicator.

`Loader.view` renders one polite status with a visible label (default
“Loading”) and a decorative spinner. Choose `layout: "block"` for centered
panel feedback, or the default `inline` to sit beside other content. Pass
`size` to resize its spinner. `hideLabel: true` visually hides the label while
keeping it available to assistive technology. Its slots are `root`,
`indicator`, `label`, and `content`.

```ts
Loader.view({ label: "Saving changes", size: "sm" }, h);

Loader.view(
  {
    label: "Loading account",
    hideLabel: true,
    children: [
      Layout.Row.view(
        {
          children: [
            Skeleton.view({ shape: "circle" }, h),
            Skeleton.view({ shape: "text", width: "60%" }, h),
          ],
        },
        h,
      ),
      Skeleton.view({ height: "120px" }, h),
    ],
  },
  h,
);
```

Supplying `children` replaces the spinner and defaults Loader to block layout.
These children are decorative placeholders: Loader hides the group from
accessibility APIs and exposes a single status label. Keep interactive controls
outside this slot. Set `aria-busy` on the surrounding content region while it
is loading; keep the Loader status outside that busy region so announcements
are not deferred. For measured completion, use `Progress.view` with `value`
and `max` instead.

## Metrics and technical details

`Badge` and `Tag` share neutral, muted, accent, success, warning, danger, and
info tones. Badge adds outline and monospace options; Tag keeps selection and
removal actions. `Progress` supports compact bars, tones, and a visible caption
that is also announced as its value text. `Card` can use `flush: true` for edge
to edge tables and lists.

`DescriptionList` renders semantic term and value pairs in horizontal or stacked
rows. Values can be plain text, code, muted text, or a group of chips. Omitted
values show an em dash by default. `Stat` pairs a label and value with an
optional description, trend, and extra content such as a progress bar. A trend's
tone can be overridden when a downward change is good.

`Legend` renders an accessible list with decorative swatches, icons, or symbols.
Its markers accept a shared tone or a CSS color. `CodeBlock` renders read-only
source with optional line numbers, scrolling, copy state, and a pure syntax
highlighter. The `highlight` export from `@foldworks/code-editor` implements
its highlighter contract for supported languages; other languages stay plain.
The application handles `copy.onCopy` and can use `CodeBlock.writeClipboard`
inside an Effect UI command.

## Dense lists and tables

`Item.view` accepts a static item with `actions`, a button item with `onClick`,
or a link item with `href`. Interactive items use native buttons or links, with
`isSelected`, `isDisabled`, and non-interactive `trailing` content. Use `isPressed`
on button items for toggle state. Keep nested controls in a static item's
`actions` instead of putting them inside an interactive item.

`Table.view` still accepts simple string columns and array rows. Object columns
add width and alignment. Object rows require a stable `key` and can have
selection, tone, click handling, and an accessible label. Set `rowHeaders` to
make the first cell of each body row a row header; cell objects can override
that choice and add spans, width, alignment, attributes, and StyleX styles.

```ts
Table.view(
  {
    caption: "Recent invoices",
    rowHeaders: true,
    columns: [
      { label: "Invoice", width: "12rem" },
      { label: "Amount", align: "end" },
    ],
    rows: invoices.map((invoice) => ({
      key: invoice.id,
      cells: [invoice.number, { content: invoice.amount }],
      onClick: Message.OpenedInvoice({ id: invoice.id }),
      ariaLabel: `Open invoice ${invoice.number}`,
      isSelected: invoice.id === selectedInvoiceId,
    })),
  },
  h,
);
```

The row's first cell contains a keyboard-focusable button when `onClick` is
provided. `slotProps` styles the root, table, caption, head, body, header cells,
rows, and body cells. Use `@foldworks/data-table` or `@foldworks/data-grid` for
sorting, selection controls, and grid behavior.

## Stateless tooltips

`Tooltip.view({ mode: "stateless", ... })` displays a plain-text panel on hover
or focus without adding tooltip state to the application model. The default
trigger is a focusable span; `renderTrigger` lets an existing button or link own
focus. An `id` connects the trigger with `aria-describedby`; without one, the
label is attached with `aria-description`.

```ts
Tooltip.view(
  {
    mode: "stateless",
    id: "save-help",
    trigger: ["Save"],
    label: "Save the current draft",
    placement: "bottom",
    renderTrigger: (attrs, children, h) =>
      h.button
        .attrs(attrs)
        .type("button")
        .onClick(Message.Saved())
        .children(...children),
  },
  h,
);
```

The stateless panel uses CSS positioning and supports `top`, `bottom`, `start`,
and `end`. Use `Stateful.Tooltip` for hover delay, Escape handling, and viewport
collision. Tooltip labels are non-interactive text; use a popover for controls.

## Floating layers

`Stateful.Layer` centralizes the portal-first anchor defaults used by Menu,
Popover, Tooltip, and Combobox: bottom-start placement, viewport collision
padding, a six-pixel gap, and portaling to the containing root. Override any
anchor field per instance. The underlying `effect/ui/kit` engines own positioning,
dismissal, focus, keyboard behavior, and animation lifecycle.

See [stateful integration](./stateful.md) for wiring examples.
