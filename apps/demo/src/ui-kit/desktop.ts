import { Schema as S } from "effect";
import { Command, UiSchema, type View } from "effect/ui";
import type { Html } from "effect/ui/html";
import {
  Breadcrumb,
  Button,
  DateInput,
  EditableText,
  Layout,
  OverflowList,
  Panel,
  PanelStack,
  Shortcuts,
  Stateful,
  TokenField,
  Toolbar,
} from "@foldworks/ui";

export const commands: ReadonlyArray<Shortcuts.Binding> = [
  {
    id: "save",
    label: "Save workspace",
    shortcut: Shortcuts.shortcut("s", "Mod", "Shift"),
  },
  {
    id: "inspect",
    label: "Inspect selection",
    shortcut: Shortcuts.shortcut("i", "Mod", "Shift"),
  },
  {
    id: "global-preview",
    label: "Preview workspace",
    shortcut: Shortcuts.shortcut("Enter", "Mod"),
  },
  {
    id: "preview",
    label: "Preview inspector",
    shortcut: Shortcuts.shortcut("Enter", "Mod"),
    scope: "desktop-inspector",
    allowEditable: true,
  },
];

const MenuTreeState = S.Struct({
  open: S.Boolean,
  openPath: S.Array(S.String),
});
type MenuTreeState = typeof MenuTreeState.Type;
const closedMenuTree: MenuTreeState = { open: false, openPath: [] };

const MenuTreeKey = S.Literals(["context", "sheetMenu", "nested"]);
const OverlayKind = S.Literals(["drawer", "sheet", "alert"]);

export const Model = S.Struct({
  platform: Shortcuts.Platform,
  commandsEnabled: S.Boolean,
  isMenuOpen: S.Boolean,
  paletteQuery: S.String,
  context: MenuTreeState,
  sheetMenu: MenuTreeState,
  nested: MenuTreeState,
  editable: EditableText.Model,
  name: S.String,
  multiline: EditableText.Model,
  description: S.String,
  tokens: TokenField.Model,
  values: S.Array(S.String),
  stack: PanelStack.Model,
  breadcrumbs: OverflowList.Model,
  actions: OverflowList.Model,
  isDrawerOpen: S.Boolean,
  isSheetOpen: S.Boolean,
  isAlertOpen: S.Boolean,
  date: DateInput.Model,
  deadline: S.NullOr(DateInput.CalendarDate),
  compact: S.Boolean,
  sort: S.String,
  announcement: S.String,
  saveCount: S.Number,
});
export type Model = typeof Model.Type;

export const Message = UiSchema.TaggedEnum({
  Invoked: { id: S.String },
  ToggledCommands: {},
  Registered: { message: Shortcuts.Message },
  SetMenuOpen: { open: S.Boolean },
  PickedMenu: { id: S.String },
  ChangedPaletteQuery: { query: S.String },
  OpenedMenuTree: { which: MenuTreeKey, path: S.Array(S.String) },
  ClosedMenuTree: { which: MenuTreeKey, path: S.Array(S.String) },
  SelectedMenuTree: { which: MenuTreeKey, id: S.String, isChecked: S.Boolean },
  Editable: { message: EditableText.Message },
  Multiline: { message: EditableText.Message },
  Tokens: { message: TokenField.Message },
  Stack: { message: PanelStack.Message },
  Breadcrumbs: { message: OverflowList.Message },
  Actions: { message: OverflowList.Message },
  SetOverlayOpen: { kind: OverlayKind, open: S.Boolean },
  Date: { message: DateInput.Message },
});
export type Message = typeof Message.Type;

export type UpdateResult = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message> | Command.Issued<Message, never, any, any>>;
}>;

export const initialModel: Model = {
  commandsEnabled: true,
  platform:
    typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
      ? "mac"
      : "other",
  isMenuOpen: false,
  paletteQuery: "",
  sheetMenu: closedMenuTree,
  context: closedMenuTree,
  nested: closedMenuTree,
  editable: EditableText.init("desktop-name"),
  name: "Launch readiness",
  multiline: EditableText.init("desktop-description"),
  description: "Review the release checklist with the platform team.",
  tokens: TokenField.init("desktop-tags"),
  values: ["Platform", "Design"],
  stack: PanelStack.init("desktop-stack", "project"),
  breadcrumbs: OverflowList.init(),
  actions: OverflowList.init(),
  isDrawerOpen: false,
  isSheetOpen: false,
  isAlertOpen: false,
  date: DateInput.init({
    id: "desktop-date",
    today: { year: 2026, month: 9, day: 22 },
  }),
  deadline: { year: 2026, month: 9, day: 24 },
  compact: true,
  sort: "name",
  announcement: "Workspace ready.",
  saveCount: 0,
};

const tokenConfig = (model: Model): TokenField.Config => ({
  values: model.values,
  options: ["Platform", "Design", "Operations", "Engineering"].map((value) => ({
    value,
    label: value,
  })),
  allowCustom: true,
  maxCount: 5,
  deduplicate: (value) => value.toLowerCase(),
  validate: (value) => (value.length > 24 ? "Tags must be 24 characters or fewer." : undefined),
});

const deadlineCodec = DateInput.numericLocale("en-GB");
const dateConfig = (model: Model): DateInput.Config => ({
  value: model.deadline,
  codec: deadlineCodec,
  min: { year: 2026, month: 9, day: 22 },
  max: { year: 2026, month: 12, day: 31 },
  disabledDates: [{ year: 2026, month: 9, day: 25 }],
});

const activeCommands = (model: Model) =>
  commands.map((command) => ({
    ...command,
    isDisabled: !model.commandsEnabled,
  }));

const menuItems = (model: Model): ReadonlyArray<Stateful.ContextMenu.Item> => [
  { id: "save", label: "Save workspace", command: activeCommands(model)[0]! },
  {
    id: "view",
    label: "View options",
    children: [
      {
        id: "compact",
        label: "Compact rows",
        kind: "checkbox",
        isChecked: model.compact,
      },
      {
        id: "sort",
        label: "Sort by",
        children: [
          {
            id: "name",
            label: "Name",
            kind: "radio",
            isChecked: model.sort === "name",
          },
          {
            id: "date",
            label: "Modified date",
            kind: "radio",
            isChecked: model.sort === "date",
          },
        ],
      },
      { id: "locked", label: "Administrator settings", isDisabled: true },
    ],
  },
];

const invoke = (model: Model, id: string): Model => ({
  ...model,
  saveCount: model.saveCount + (id === "save" ? 1 : 0),
  announcement:
    id === "save"
      ? `Workspace saved (${model.saveCount + 1}).`
      : id === "preview"
        ? "Inspector preview requested."
        : `${id} requested.`,
});

export const update = (model: Model, message: Message): UpdateResult => {
  switch (message._tag) {
    case "ToggledCommands":
      return { model: { ...model, commandsEnabled: !model.commandsEnabled } };
    case "Invoked":
      return { model: invoke(model, message.id) };
    case "Registered":
      return { model: invoke(model, message.message.id) };
    case "SetMenuOpen":
      return { model: { ...model, isMenuOpen: message.open } };
    case "PickedMenu":
      return { model: invoke({ ...model, isMenuOpen: false }, message.id) };
    case "ChangedPaletteQuery":
      return { model: { ...model, paletteQuery: message.query } };
    case "OpenedMenuTree":
      return {
        model: {
          ...model,
          [message.which]: {
            open: true,
            openPath: message.path.length === 0 ? [] : message.path,
          },
        },
      };
    case "ClosedMenuTree":
      return {
        model: {
          ...model,
          [message.which]:
            message.path.length === 0
              ? closedMenuTree
              : { open: true, openPath: message.path.slice(0, -1) },
        },
      };
    case "SelectedMenuTree": {
      const { which, id, isChecked } = message;
      const isToggle = id === "compact" || id === "name" || id === "date";
      let next: Model = isToggle ? model : { ...model, [which]: closedMenuTree };
      next =
        id === "compact"
          ? { ...next, compact: isChecked }
          : id === "name" || id === "date"
            ? { ...next, sort: id }
            : invoke(next, id);
      return { model: next };
    }
    case "Editable":
    case "Multiline": {
      const key = message._tag === "Editable" ? "editable" : "multiline";
      const valueKey = key === "editable" ? "name" : "description";
      const r = EditableText.update(model[key], message.message, {
        value: model[valueKey],
        blur: "keep",
        validate: (value) => (value.trim() ? undefined : "Enter a name."),
      });
      return {
        model: {
          ...model,
          [key]: r.model,
          [valueKey]: r.outMessage?._tag === "Committed" ? r.outMessage.value : model[valueKey],
        },
        commands: (r.commands ?? []).map((c) =>
          Command.map(c, (childMessage): Message =>
            key === "editable"
              ? Message.Editable({ message: childMessage })
              : Message.Multiline({ message: childMessage }),
          ),
        ),
      };
    }
    case "Tokens": {
      const r = TokenField.update(model.tokens, message.message, tokenConfig(model));
      return {
        model: {
          ...model,
          tokens: r.model,
          values: r.outMessage?.values ?? model.values,
        },
        commands: (r.commands ?? []).map((c) =>
          Command.map(c, (childMessage): Message => Message.Tokens({ message: childMessage })),
        ),
      };
    }
    case "Stack": {
      const r = PanelStack.update(model.stack, message.message);
      const step =
        r.outMessage?._tag === "Push"
          ? PanelStack.push(r.model, r.outMessage)
          : r.outMessage?._tag === "Pop"
            ? PanelStack.pop(r.model)
            : r;
      return {
        model: { ...model, stack: step.model },
        commands: (step.commands ?? []).map((c) =>
          Command.map(c, (childMessage): Message => Message.Stack({ message: childMessage })),
        ),
      };
    }
    case "Breadcrumbs":
      return {
        model: {
          ...model,
          breadcrumbs: OverflowList.update(model.breadcrumbs, message.message).model,
        },
      };
    case "Actions":
      return {
        model: {
          ...model,
          actions: OverflowList.update(model.actions, message.message).model,
        },
      };
    case "SetOverlayOpen":
      return {
        model:
          message.kind === "drawer"
            ? { ...model, isDrawerOpen: message.open }
            : message.kind === "sheet"
              ? { ...model, isSheetOpen: message.open }
              : { ...model, isAlertOpen: message.open },
      };
    case "Date": {
      const r = DateInput.update(model.date, message.message, dateConfig(model));
      return {
        model: {
          ...model,
          date: r.model,
          deadline: r.outMessage ? r.outMessage.value : model.deadline,
        },
      };
    }
  }
};

export const view = <ParentMessage>(
  model: Model,
  toParentMessage: (message: Message) => ParentMessage,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const send = toParentMessage;
  const bindings = activeCommands(model);
  const paths = ["Foldworks", "Workspaces", "Platform", "Projects", model.name].map(
    (label, index) => ({
      id: `crumb-${index}`,
      label,
      current: index === 4,
    }),
  );
  const actions = ["Save workspace", "Inspect selection", "Export", "Duplicate", "Archive"].map(
    (label, index) => ({ id: `action-${index}`, label }),
  );

  const inspector = h.div.id("desktop-inspector").children(
    PanelStack.view(
      {
        model: model.stack,
        toParentMessage: (message) => send(Message.Stack({ message })),
        title: (id) =>
          id === "project"
            ? "Project inspector"
            : id === "permissions"
              ? "Permissions"
              : "Advanced permissions",
        render: (id) =>
          id === "project"
            ? Layout.stack(
                {
                  gap: "sm",
                  children: [
                    EditableText.view(
                      {
                        model: model.editable,
                        value: model.name,
                        label: "project name",
                        blur: "keep",
                        toParentMessage: (message) => send(Message.Editable({ message })),
                      },
                      h,
                    ),
                    EditableText.view(
                      {
                        model: model.multiline,
                        value: model.description,
                        label: "description",
                        multiline: true,
                        blur: "keep",
                        toParentMessage: (message) => send(Message.Multiline({ message })),
                      },
                      h,
                    ),
                    Button.view(
                      {
                        label: "Permissions",
                        attrs: { id: "desktop-permissions" },
                        variant: "outline",
                        onClick: send(
                          Message.Stack({
                            message: PanelStack.Message.RequestedPush({
                              id: "permissions",
                              returnFocusId: "desktop-permissions",
                            }),
                          }),
                        ),
                      },
                      h,
                    ),
                  ],
                },
                h,
              )
            : id === "permissions"
              ? Layout.stack(
                  {
                    gap: "sm",
                    children: [
                      h.p.children("Platform and Design can edit this workspace."),
                      Button.view(
                        {
                          label: "Advanced permissions",
                          attrs: { id: "desktop-advanced" },
                          variant: "outline",
                          onClick: send(
                            Message.Stack({
                              message: PanelStack.Message.RequestedPush({
                                id: "advanced",
                                returnFocusId: "desktop-advanced",
                              }),
                            }),
                          ),
                        },
                        h,
                      ),
                    ],
                  },
                  h,
                )
              : h.p.children("Only workspace owners can change retention and export policy."),
      },
      h,
    ),
  );

  return h.section.id("desktop-primitives").children(
    Shortcuts.registration(
      {
        bindings,
        platform: model.platform,
        toParentMessage: (message) => send(Message.Registered({ message })),
      },
      h,
    ),
    Panel.view(
      {
        title: "Desktop workspace",
        description:
          "Shared commands, measured action rows, controlled editing, and nested inspectors.",
        children: [
          Layout.stack(
            {
              gap: "md",
              children: [
                OverflowList.view(
                  {
                    model: model.breadcrumbs,
                    items: paths,
                    label: "Workspace path",
                    direction: "start",
                    minVisible: 1,
                    toParentMessage: (message) => send(Message.Breadcrumbs({ message })),
                    renderItem: (item) =>
                      item.current
                        ? Breadcrumb.view({ items: [], current: item.label }, h)
                        : h.button
                            .attr("type", "button")
                            .on("click", send(Message.Invoked({ id: item.label })))
                            .children(item.label, " / "),
                    measureItem: (item) =>
                      item.current
                        ? Breadcrumb.view({ items: [], current: item.label }, h)
                        : h.button.attr("type", "button").children(item.label, " / "),
                  },
                  h,
                ),
                Toolbar.view(
                  {
                    title: model.name,
                    description: `${model.values.length} teams · ${model.compact ? "Compact" : "Comfortable"} · Sort by ${model.sort}`,
                    actions: [
                      Button.view(
                        {
                          command: {
                            definition: bindings[0]!,
                            platform: model.platform,
                            toMessage: (id) => send(Message.Invoked({ id })),
                          },
                        },
                        h,
                      ),
                    ],
                  },
                  h,
                ),
                OverflowList.view(
                  {
                    model: model.actions,
                    items: actions,
                    label: "Workspace actions",
                    minVisible: 1,
                    toParentMessage: (message) => send(Message.Actions({ message })),
                    renderItem: (item) =>
                      Button.view(
                        {
                          label: item.label,
                          variant: "outline",
                          ...(["action-0", "action-1"].includes(item.id)
                            ? {
                                command: {
                                  definition: bindings[item.id === "action-0" ? 0 : 1]!,
                                  platform: model.platform,
                                  toMessage: (id: string) => send(Message.Invoked({ id })),
                                },
                              }
                            : {
                                onClick: send(Message.Invoked({ id: item.label })),
                              }),
                        },
                        h,
                      ),
                    measureItem: (item) =>
                      Button.view({ label: item.label, variant: "outline" }, h),
                  },
                  h,
                ),
                Layout.Grid.view(
                  {
                    columns: { base: 1, lg: 2 },
                    gap: "lg",
                    children: [
                      Layout.stack(
                        {
                          gap: "md",
                          children: [
                            Stateful.Menu.view(
                              {
                                key: "desktop-menu",
                                open: model.isMenuOpen,
                                items: bindings.slice(0, 2).map(Stateful.Menu.fromCommand),
                                trigger: ["Workspace commands"],
                                ariaLabel: "Workspace commands",
                                platform: model.platform,
                                onOpen: () => send(Message.SetMenuOpen({ open: true })),
                                onClose: () => send(Message.SetMenuOpen({ open: false })),
                                onPick: (id) => send(Message.PickedMenu({ id })),
                              },
                              h,
                            ),
                            Stateful.Command.view(
                              {
                                key: "desktop-palette",
                                query: model.paletteQuery,
                                items: bindings.slice(0, 2).map(Stateful.Command.fromCommand),
                                ariaLabel: "Search workspace commands",
                                platform: model.platform,
                                onSearchChange: (query) =>
                                  send(Message.ChangedPaletteQuery({ query })),
                                onSelect: (id) => send(Message.Invoked({ id })),
                              },
                              h,
                            ),
                            Button.view(
                              {
                                label: model.commandsEnabled
                                  ? "Disable workspace commands"
                                  : "Enable workspace commands",
                                variant: "outline",
                                onClick: send(Message.ToggledCommands()),
                              },
                              h,
                            ),
                            h.details.children(
                              h.summary.children("Keyboard shortcut reference"),
                              Shortcuts.reference(
                                {
                                  bindings,
                                  platform: model.platform,
                                  onInvoke: (id) => send(Message.Invoked({ id })),
                                },
                                h,
                              ),
                            ),
                            Stateful.ContextMenu.view(
                              {
                                key: "desktop-context",
                                open: model.context.open,
                                openPath: model.context.openPath,
                                items: menuItems(model),
                                label: "Project context menu",
                                context: true,
                                trigger: ["Right-click this project · Shift+F10"],
                                platform: model.platform,
                                onOpen: (path) =>
                                  send(
                                    Message.OpenedMenuTree({
                                      which: "context",
                                      path: [...path],
                                    }),
                                  ),
                                onClose: (path) =>
                                  send(
                                    Message.ClosedMenuTree({
                                      which: "context",
                                      path: [...path],
                                    }),
                                  ),
                                onSelect: (id, isChecked) =>
                                  send(
                                    Message.SelectedMenuTree({
                                      which: "context",
                                      id,
                                      isChecked,
                                    }),
                                  ),
                              },
                              h,
                            ),
                            Stateful.Menu.Nested.view(
                              {
                                key: "desktop-nested",
                                open: model.nested.open,
                                openPath: model.nested.openPath,
                                items: menuItems(model),
                                label: "View settings",
                                platform: model.platform,
                                onOpen: (path) =>
                                  send(
                                    Message.OpenedMenuTree({
                                      which: "nested",
                                      path: [...path],
                                    }),
                                  ),
                                onClose: (path) =>
                                  send(
                                    Message.ClosedMenuTree({
                                      which: "nested",
                                      path: [...path],
                                    }),
                                  ),
                                onSelect: (id, isChecked) =>
                                  send(
                                    Message.SelectedMenuTree({
                                      which: "nested",
                                      id,
                                      isChecked,
                                    }),
                                  ),
                              },
                              h,
                            ),
                          ],
                        },
                        h,
                      ),
                      Layout.stack(
                        {
                          gap: "md",
                          children: [
                            inspector,
                            h.form
                              .id("desktop-form")
                              .on("submit", send(Message.Invoked({ id: "save" })))
                              .children(
                                TokenField.view(
                                  {
                                    ...tokenConfig(model),
                                    model: model.tokens,
                                    label: "Project teams",
                                    name: "teams",
                                    toParentMessage: (message) => send(Message.Tokens({ message })),
                                  },
                                  h,
                                ),
                                DateInput.view(
                                  {
                                    ...dateConfig(model),
                                    model: model.date,
                                    label: "Deadline",
                                    name: "deadline",
                                    toParentMessage: (message) => send(Message.Date({ message })),
                                  },
                                  h,
                                ),
                              ),
                          ],
                        },
                        h,
                      ),
                    ],
                  },
                  h,
                ),
                Layout.row(
                  {
                    gap: "sm",
                    wrap: true,
                    children: [
                      Button.view(
                        {
                          label: "Open activity drawer",
                          variant: "outline",
                          onClick: send(
                            Message.SetOverlayOpen({
                              kind: "drawer",
                              open: true,
                            }),
                          ),
                        },
                        h,
                      ),
                      Button.view(
                        {
                          label: "Open settings sheet",
                          variant: "outline",
                          onClick: send(
                            Message.SetOverlayOpen({
                              kind: "sheet",
                              open: true,
                            }),
                          ),
                        },
                        h,
                      ),
                    ],
                  },
                  h,
                ),
                h.p.attr("role", "status").id("desktop-announcement").children(model.announcement),
              ],
            },
            h,
          ),
        ],
      },
      h,
    ),
    Stateful.Drawer.view(
      {
        key: "desktop-drawer",
        open: model.isDrawerOpen,
        title: "Workspace activity",
        onClose: () => send(Message.SetOverlayOpen({ kind: "drawer", open: false })),
        content: ({ initialFocus, close }, child) => [
          initialFocus(child.button)
            .on("click", send(Message.SetOverlayOpen({ kind: "alert", open: true })))
            .children("Clear activity"),
          child.p.children("All changes are persisted by the host application."),
          close(child.button).children("Close activity"),
        ],
      },
      h,
    ),
    Stateful.Sheet.view(
      {
        key: "desktop-sheet",
        open: model.isSheetOpen,
        title: "Workspace settings",
        onClose: () => send(Message.SetOverlayOpen({ kind: "sheet", open: false })),
        content: ({ initialFocus, close }, child) => [
          initialFocus(child.input).attr("aria-label", "Settings name").value(model.name),
          Stateful.Menu.Nested.view(
            {
              key: "desktop-sheet-menu",
              open: model.sheetMenu.open,
              openPath: model.sheetMenu.openPath,
              items: menuItems(model),
              label: "Sheet view options",
              onOpen: (path) =>
                send(
                  Message.OpenedMenuTree({
                    which: "sheetMenu",
                    path: [...path],
                  }),
                ),
              onClose: (path) =>
                send(
                  Message.ClosedMenuTree({
                    which: "sheetMenu",
                    path: [...path],
                  }),
                ),
              onSelect: (id, isChecked) =>
                send(
                  Message.SelectedMenuTree({
                    which: "sheetMenu",
                    id,
                    isChecked,
                  }),
                ),
            },
            child,
          ),
          close(child.button).children("Close settings"),
        ],
      },
      h,
    ),
    Stateful.AlertDialog.view(
      {
        key: "desktop-alert",
        open: model.isAlertOpen,
        title: "Clear activity?",
        description: "This demo requests confirmation without deleting records.",
        onClose: () => send(Message.SetOverlayOpen({ kind: "alert", open: false })),
        content: ({ initialFocus, close }, child) => [
          initialFocus(close(child.button)).children("Keep activity"),
          close(child.button).children("Confirm clear"),
        ],
      },
      h,
    ),
  );
};
