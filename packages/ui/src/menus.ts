import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { catalogStyles as styles } from "./catalog.styles";
import { applyStyled, type Children, type StyledConfig } from "./catalog.shared";
import { appendInlineStyle, applySx } from "./sx";

export type MenuItem<Message> = Readonly<{
  id: string;
  label: string;
  media?: View.Input<Message>;
  shortcut?: string;
  isDisabled?: boolean;
  isDestructive?: boolean;
  onSelect: Message;
}>;

export type MenuGroup<Message> = Readonly<{
  label?: string;
  items: ReadonlyArray<MenuItem<Message>>;
}>;

const menuContent = <Message>(
  groups: ReadonlyArray<MenuGroup<Message>>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applySx(styles.floating))
    .attr("role", "menu")
    .children(
      ...groups.flatMap((group) => [
        ...(group.label === undefined
          ? []
          : [
              h.div
                .pipe(applySx(styles.menuLabel))
                .attr("role", "presentation")
                .children(group.label),
            ]),
        h.div.attr("role", "group").children(
          ...group.items.map((item) => {
            let btn = h.button
              .pipe(applySx(styles.menuItem, styles.focusable))
              .attr("type", "button")
              .attr("role", "menuitem")
              .disabled(item.isDisabled === true)
              .on("click", item.onSelect)
              .attr("data-menu-item-id", item.id);
            if (item.isDestructive === true) {
              btn = appendInlineStyle(btn, { color: "var(--destructive)" });
            }
            return btn.children(
              ...(item.media === undefined ? [] : [item.media]),
              item.label,
              ...(item.shortcut === undefined
                ? []
                : [h.span.style({ marginLeft: "auto", opacity: "0.65" }).children(item.shortcut)]),
            );
          }),
        ),
      ]),
    );

type MenuConfig<Message> = StyledConfig<Message> &
  Readonly<{
    id: string;
    trigger: Children<Message>;
    groups: ReadonlyArray<MenuGroup<Message>>;
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => Message;
    ariaLabel?: string;
  }>;

const dropdownMenu = <Message>(
  config: MenuConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div.pipe(applyStyled(config)).children(
    h.button
      .pipe(applySx(styles.toggle, styles.focusable))
      .attr("type", "button")
      .attr("aria-haspopup", "menu")
      .attr("aria-expanded", `${config.isOpen}`)
      .attr("aria-controls", `${config.id}-menu`)
      .on("click", config.onOpenChange(!config.isOpen))
      .children(...config.trigger),
    ...(config.isOpen
      ? [
          (config.ariaLabel === undefined
            ? h.div.id(`${config.id}-menu`)
            : h.div.id(`${config.id}-menu`).attr("aria-label", config.ariaLabel)
          ).children(menuContent(config.groups, h)),
        ]
      : []),
  );

const contextMenu = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      id: string;
      children: Children<Message>;
      groups: ReadonlyArray<MenuGroup<Message>>;
      isOpen: boolean;
      onOpen: Message;
    }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config))
    .on("contextmenu", config.onOpen, { preventDefault: true })
    .attr("aria-haspopup", "menu")
    .children(...config.children, ...(config.isOpen ? [menuContent(config.groups, h)] : []));

const menubar = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      menus: ReadonlyArray<
        Readonly<{
          id: string;
          label: string;
          groups: ReadonlyArray<MenuGroup<Message>>;
          isOpen: boolean;
          onToggle: Message;
        }>
      >;
      ariaLabel?: string;
    }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config, styles.inset, styles.group))
    .attr("role", "menubar")
    .attr("aria-label", config.ariaLabel ?? "Application menu")
    .children(
      ...config.menus.map((menu) =>
        h.div.children(
          h.button
            .pipe(applySx(styles.menuItem, styles.focusable))
            .attr("type", "button")
            .attr("role", "menuitem")
            .attr("aria-haspopup", "menu")
            .attr("aria-expanded", `${menu.isOpen}`)
            .on("click", menu.onToggle)
            .children(menu.label),
          ...(menu.isOpen ? [menuContent(menu.groups, h)] : []),
        ),
      ),
    );

type CommandItem<Message> = Readonly<{
  id: string;
  label: string;
  group?: string;
  keywords?: ReadonlyArray<string>;
  media?: View.Input<Message>;
  isDisabled?: boolean;
  onSelect: Message;
}>;

/** @deprecated Use Stateful.Command for keyboard selection and fuzzy search. */
const command = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      query: string;
      items: ReadonlyArray<CommandItem<Message>>;
      onQueryChange: (query: string) => Message;
      placeholder?: string;
      emptyLabel?: string;
      ariaLabel?: string;
    }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const normalizedQuery = config.query.trim().toLocaleLowerCase();
  const visibleItems = config.items.filter(
    (item) =>
      normalizedQuery === "" ||
      [item.label, ...(item.keywords ?? [])].some((value) =>
        value.toLocaleLowerCase().includes(normalizedQuery),
      ),
  );
  const groups = visibleItems.reduce((accumulator, item) => {
    const group = item.group ?? "Commands";
    const entries = accumulator.get(group) ?? [];
    accumulator.set(group, [...entries, item]);
    return accumulator;
  }, new Map<string, ReadonlyArray<CommandItem<Message>>>());
  return h.div
    .pipe(applyStyled(config, styles.surface, styles.command))
    .attr("role", "combobox")
    .attr("aria-label", config.ariaLabel ?? "Command menu")
    .children(
      h.input
        .pipe(applySx(styles.control, styles.focusable))
        .value(config.query)
        .attr("placeholder", config.placeholder ?? "Type a command or search…")
        .attr("aria-autocomplete", "list")
        .on("input", ({ value }) => config.onQueryChange(value)),
      h.div
        .pipe(applySx(styles.commandList))
        .attr("role", "listbox")
        .children(
          ...(visibleItems.length === 0
            ? [
                h.div
                  .pipe(applySx(styles.description))
                  .children(config.emptyLabel ?? "No results found."),
              ]
            : [...groups.entries()].flatMap(([group, items]) => [
                h.div.pipe(applySx(styles.menuLabel)).children(group),
                h.div
                  .attr("role", "group")
                  .attr("aria-label", group)
                  .children(
                    ...items.map((item) =>
                      h.button
                        .pipe(applySx(styles.menuItem, styles.focusable))
                        .attr("type", "button")
                        .attr("role", "option")
                        .disabled(item.isDisabled === true)
                        .on("click", item.onSelect)
                        .attr("data-command-item-id", item.id)
                        .children(...(item.media === undefined ? [] : [item.media]), item.label),
                    ),
                  ),
              ])),
        ),
    );
};

const combobox = <Message, Value extends string>(
  config: StyledConfig<Message> &
    Readonly<{
      id: string;
      value: Value | "";
      options: ReadonlyArray<Readonly<{ value: Value; label: string }>>;
      onChange: (value: string) => Message;
      placeholder?: string;
      ariaLabel: string;
      isDisabled?: boolean;
    }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div.pipe(applyStyled(config)).children(
    h.input
      .pipe(applySx(styles.control, styles.focusable))
      .id(config.id)
      .value(config.value)
      .attr("placeholder", config.placeholder ?? "Search…")
      .attr("aria-label", config.ariaLabel)
      .attr("list", `${config.id}-options`)
      .attr("autocomplete", "off")
      .disabled(config.isDisabled === true)
      .on("input", ({ value }) => config.onChange(value)),
    h.datalist
      .id(`${config.id}-options`)
      .children(
        ...config.options.map((option) =>
          h.option.attr("value", option.value).attr("label", option.label),
        ),
      ),
  );

export const Combobox = { view: combobox } as const;
export const Command = { view: command } as const;
export const ContextMenu = { view: contextMenu } as const;
export const DropdownMenu = { view: dropdownMenu } as const;
export const Menubar = { view: menubar } as const;
