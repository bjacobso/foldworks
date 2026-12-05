# Stateful UI integration

Import `Stateful` from `@foldworks/ui` for styled Tabs, Dialog, Select, Command,
Menu, Popover, Tooltip, Combobox, and Toast submodels. Import the base CSS and a theme and configure the StyleX transform as
described in the package README. The adapters use the existing theme; their
appearance is shared with the root primitives.

The application owns selected values and business actions. `effect/ui/kit` owns
temporary interaction state, focus management, keyboard navigation, and floating
positioning. Render `Stateful.*.view(config, h)` directly in your Effect UI view
and pass parent message callbacks. These components require no application
subscriptions. Keep component IDs stable and unique.

## Complete tabs module

This module can be embedded as a child of an Effect UI application. Its model stores
the selected value; arrow keys and clicks emit `onSelect` through the parent message
union.

```ts
import { Stateful } from "@foldworks/ui";
import { Schema as S } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

const Tab = S.Literals(["overview", "settings"]);
type Tab = typeof Tab.Type;

export const Model = S.Struct({
  selected: Tab,
});
export type Model = typeof Model.Type;

export const Message = UiSchema.TaggedEnum({
  SelectedTab: { value: Tab },
});
export type Message = typeof Message.Type;

export const AccountTabs = Html.component({
  name: "AccountTabs",
  model: Model,
  message: Message,
}).make({
  init: () => ({ selected: "overview" as Tab }),
  update: ($, message) =>
    Message.match(message, {
      SelectedTab: ({ value }) => $.evolve({ selected: value }),
    }),
  view: (h, model) =>
    Stateful.Tabs.view<Message, Tab>(
      {
        ariaLabel: "Account views",
        value: model.selected,
        tabs: [
          { value: "overview", label: "Overview", content: ["Account overview"] },
          { value: "settings", label: "Settings", content: ["Account settings"] },
        ],
        onSelect: (value) => Message.SelectedTab({ value }),
      },
      h,
    ),
});
```

Set `activateOnFocus: false` to move focus with arrow keys while
requiring Enter or Space to select. Set `orientation: "Vertical"` in the adapter
for vertical layout and Up/Down navigation. Set `isDisabled: true` on an item to
skip it. Panels remain mounted and inactive panels are hidden.

## Dialog

Store an `open: boolean` in the parent model and pass `open`, `onClose`, and
content builders to `Stateful.Dialog.view(config, h)`:

```ts
Stateful.Dialog.view(
  {
    open: model.profileOpen,
    onClose: () => Message.ClosedProfile(),
    title: [profileIcon, "Edit profile"],
    description: "Changes apply to your public profile.",
    size: "md",
    dividers: true,
    content: [h.input.ariaLabel("Display name")],
    footer: [Button.view({ label: "Cancel", onClick: Message.ClosedProfile() }, h)],
  },
  h,
);
```

Content uses the parent's `Html.H<Message>` builder so application actions dispatch
parent messages directly. Transitions respect `prefers-reduced-motion`.

## Select

Pass controlled `value`, `options`, and `onSelect` to `Stateful.Select.view(config, h)`:

```ts
Stateful.Select.view<Message, Department>(
  {
    value: model.department,
    ariaLabel: "Department",
    name: "department",
    options: [
      { value: "Engineering", label: "Engineering" },
      { value: "Operations", label: "Operations", isDisabled: true },
      { value: "People", label: "People" },
    ],
    onSelect: (value) => Message.SelectedDepartment({ value }),
  },
  h,
);
```

Omit `value` for no selection. `name` adds the engine's hidden form input.
Read-only mode permits navigation while preventing selection. Disabled mode
prevents opening. This styled adapter supports a flat, single-selection list.

## Command

Render `Stateful.Command.view({ ariaLabel, items, onSelect }, h)`. Each item has
a unique `value`, `label`, and optional `group`, `keywords`, `media`, or
`isDisabled`. Handle `onSelect(value)` in the parent to perform the action.
Selection preserves the search; closing a containing dialog is application-owned.

Search is case-insensitive and supports subsequences and keywords. Exact and
prefix matches rank higher. Set `loop: true` to wrap keyboard navigation;
otherwise it stops at the ends. Pass a `filter(query, item)` returning positive
scores for custom ranking. For remote results, use `shouldFilter: false`, handle
`onQueryChange(query)` to fetch, and pass the resulting items back. The parent
must discard stale responses. Removed active results fall back to the first
enabled match.

## Anchored Menu, Popover, and Tooltip

Render `Stateful.Menu.view` with a flat item list with optional groups, shortcuts,
media, disabled state, and destructive styling, plus `onSelect`. The underlying
`effect/ui/kit` engine supplies arrow/Home/End navigation, typeahead, focus return,
outside dismissal, pointer intent, anchoring, and portaling.

Popover and Tooltip accept trigger/content and trigger/label respectively:

```ts
Stateful.Popover.view(
  {
    open: model.filtersOpen,
    onOpen: () => Message.OpenedFilters(),
    onClose: () => Message.ClosedFilters(),
    trigger: ["Filters"],
    content: [filterForm],
    ariaLabel: "Filters",
    anchor: { placement: "bottom-end" },
  },
  h,
);

Stateful.Tooltip.view(
  {
    open: model.helpOpen,
    onOpen: () => Message.OpenedHelp(),
    onClose: () => Message.ClosedHelp(),
    trigger: [helpIcon],
    label: [h.strong("Schema help")],
  },
  h,
);
```

Popover notifies via `onOpen` and `onClose`. Tooltip owns hover delay, focus, Escape,
pointer modality, and anchored non-interactive content. Reduced-motion styling remains
in effect. `Stateful.Layer.anchor` exposes the common portal-first positioning
policy when an application needs consistent overrides.

## Combobox

Use `Stateful.Combobox.view` for single selection or `Stateful.Combobox.Multi.view`
for multiple selection. Both support editable search, keyboard navigation, anchored
results, groups, disabled and read-only states, hidden form inputs, and controlled
selections:

```ts
Stateful.Combobox.view(
  {
    options: departments,
    value: model.department,
    ariaLabel: "Department",
    name: "department",
    openOnFocus: true,
    onSelect: (value) => Message.SelectedDepartment({ value }),
  },
  h,
);
```

Set `shouldFilter: false` for server-filtered results. The parent updates the
selection from `onSelect` and clears it from `onClear`. Multi-selection
toggles membership in response to `onSelect`; render selected values as `Tag`
primitives when visible tokens are desired.

## Toast

`Stateful.Toast` is a ready-bound toast engine with `{ title, description? }`
payloads. Store `Stateful.Toast.Model`, forward `Stateful.Toast.Message` to
`Stateful.Toast.update`, and show a notification from any update:

```ts
const result = Stateful.Toast.show(model.toasts, {
  payload: { title: "Saved", description: "Workspace updated." },
  variant: "Success",
});
```

Write `result.model` and map `result.commands` with `Command.map`; those commands
implement auto-dismiss. Pass `sticky: true` to opt out or a `duration` to override
the container default. The engine pauses and versions its timer on hover, animates
entry removal, supports six viewport positions, and emits `DismissedToast`
after dismissal. Render through `Stateful.Toast.view({ model: model.toasts, position: "BottomRight", toParentMessage }, h)`.

## Working application and migration

The demo wires the original Tabs, Dialog, Select, and Command adapters end to end:

- [Model and initialization](https://github.com/bjacobso/foldworks/blob/main/apps/demo/src/ui-kit/model.ts)
- [Messages](https://github.com/bjacobso/foldworks/blob/main/apps/demo/src/ui-kit/message.ts)
- [Update forwarding and OutMessages](https://github.com/bjacobso/foldworks/blob/main/apps/demo/src/ui-kit/update.ts)
- [Views](https://github.com/bjacobso/foldworks/blob/main/apps/demo/src/ui-kit/catalog-view.ts)

Existing root `Tabs.view`, `Dialog.view`, `Select.view`, and `Command.view` remain
source-compatible. Migrate an interactive instance by switching to `Stateful.*.view`
and passing its controlled state and callbacks.
Keep native select helpers for native controls. See [capabilities](./capabilities.md)
for the specific behavior and remaining limits of each API.
