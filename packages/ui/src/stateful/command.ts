import * as Keyboard from "@foldworks/keyboard";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Combobox as KitCombobox } from "effect/ui/kit";

import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "../catalog.shared";
import { catalogStyles as styles } from "../catalog.styles";
import { statefulStyles } from "../stateful.styles";
import { applySx } from "../sx";

export type Item<Message = never, R = never> = Readonly<{
  value: string;
  label: string;
  keywords?: ReadonlyArray<string>;
  group?: string;
  isDisabled?: boolean;
  media?: Children<Message, R>;
  command?: Keyboard.Binding;
}>;

export type FilterConfig<Message = never, R = never> = Readonly<{
  items: ReadonlyArray<Item<Message, R>>;
  /** Positive scores match; larger scores rank first. */
  filter?: (query: string, item: Item<Message, R>) => number;
  /** Use for server-filtered results. The parent supplies items when its request completes. */
  shouldFilter?: boolean;
}>;

export type Slot = "root" | "input" | "list" | "group" | "groupLabel" | "item" | "empty";

export type ViewConfig<Message, R = never> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  FilterConfig<Message, R> &
  Readonly<{
    key?: string;
    query: string;
    ariaLabel: string;
    placeholder?: string;
    platform?: Keyboard.Platform;
    emptyLabel?: string;
    loop?: boolean;
    onSearchChange?: (query: string) => Message | undefined;
    onSelect?: (value: string) => Message | undefined;
    onHighlight?: (value: string | null) => Message | undefined;
  }>;

/** Deterministic subsequence matching, with exact and prefix matches ranked first. */
export const score = (text: string, query: string): number => {
  const value = text.toLocaleLowerCase();
  const search = query.trim().toLocaleLowerCase();
  if (search === "") return 1;
  if (value === search) return 4;
  if (value.startsWith(search)) return 3;
  if (value.split(/\s+/).some((word) => word.startsWith(search))) return 2;
  const contiguous = value.indexOf(search);
  if (contiguous >= 0) return 1 + 1 / (contiguous + 2);
  let cursor = 0;
  let gaps = 0;
  for (const character of search) {
    const index = value.indexOf(character, cursor);
    if (index < 0) return 0;
    gaps += index - cursor;
    cursor = index + 1;
  }
  return 1 / (gaps + 2);
};

/** Group results by their best match; preserve declaration order for tied scores. */
export const getResults = <Message = never, R = never>(
  query: string,
  config: FilterConfig<Message, R>,
): ReadonlyArray<Item<Message, R>> => {
  const groups = new Map<string, Array<{ item: Item<Message, R>; score: number }>>();
  for (const item of config.items) {
    const rank =
      config.shouldFilter === false || query.trim() === ""
        ? 1
        : (config.filter?.(query, item) ??
          Math.max(
            score(item.label, query),
            ...(item.keywords ?? []).map((keyword) => score(keyword, query)),
          ));
    if (!Number.isFinite(rank) || rank <= 0) continue;
    const group = item.group ?? "Commands";
    const entries = groups.get(group) ?? [];
    entries.push({ item, score: rank });
    groups.set(group, entries);
  }
  return [...groups.values()]
    .map((entries) => entries.sort((a, b) => b.score - a.score))
    .sort((a, b) => (b[0]?.score ?? 0) - (a[0]?.score ?? 0))
    .flatMap((entries) => entries.map(({ item }) => item));
};

/** Styled command palette backed by `effect/ui/kit`'s inline `Combobox`. */
export const view = <Message, R = never>(
  config: ViewConfig<Message, R>,
  h: Html.H<Message>,
): View.Content<Message, R> => {
  const results = getResults(config.query, config);
  const byValue = new Map(config.items.map((item) => [item.value, item]));
  const toKitItem = (item: Item<Message, R>) => ({
    value: item.value,
    label: item.label,
    group: item.group ?? "Commands",
    ...(item.isDisabled === undefined ? {} : { disabled: item.isDisabled }),
  });

  return KitCombobox(h, {
    ...(config.key === undefined ? {} : { key: config.key }),
    props: {
      open: true,
      inline: true,
      inputValue: config.query,
      items: config.items.map(toKitItem),
      filter: "none",
      filteredItems: results.map(toKitItem),
      autoHighlight: true,
      placeholder: config.placeholder ?? "Type a command or search…",
      ...(config.loop === undefined ? {} : { loopFocus: config.loop }),
    },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: () => undefined,
      RequestedInputValue: ({ inputValue }) => config.onSearchChange?.(inputValue),
      Picked: ({ value }) => (typeof value === "string" ? config.onSelect?.(value) : undefined),
      Highlighted: ({ value }) => config.onHighlight?.(value),
      Settled: () => undefined,
    },
    view: (parts) =>
      h.div.pipe(applyRoot(config, styles.surface, styles.command)).children(
        parts
          .input(h.input)
          .attr("aria-label", config.ariaLabel)
          .pipe(applySlot(config.slotProps?.input, styles.control, styles.focusable)),
        parts
          .list(h.div)
          .attr("aria-label", config.ariaLabel)
          .pipe(applySlot(config.slotProps?.list, styles.commandList))
          .children(
            ...parts.groups.map((group) => {
              const groupKey = group.key ?? "Commands";
              return parts
                .group({ element: h.div, group: groupKey })
                .pipe(applySlot(config.slotProps?.group))
                .children(
                  parts
                    .groupLabel({ element: h.div, group: groupKey })
                    .pipe(applySlot(config.slotProps?.groupLabel, styles.menuLabel))
                    .children(groupKey),
                  ...group.items.map((kitItem) => {
                    const item = byValue.get(kitItem.value);
                    const isActive = parts.highlighted === kitItem.value;
                    let option = parts
                      .item({ element: h.div, value: kitItem.value })
                      .pipe(
                        applySlot(
                          config.slotProps?.item,
                          styles.menuItem,
                          statefulStyles.selectItem,
                          isActive && statefulStyles.activeItem,
                          kitItem.disabled === true && statefulStyles.disabled,
                        ),
                      );
                    if (item?.command !== undefined) {
                      option = option.attr(
                        "aria-keyshortcuts",
                        Keyboard.aria(item.command.shortcut, config.platform ?? "other"),
                      );
                    }
                    return option.children(
                      ...(item?.media ?? []),
                      item?.label ?? kitItem.label,
                      ...(item?.command === undefined
                        ? []
                        : [
                            h.kbd
                              .pipe(applySx(statefulStyles.menuShortcut))
                              .children(
                                Keyboard.display(item.command.shortcut, config.platform ?? "other"),
                              ),
                          ]),
                    );
                  }),
                );
            }),
          ),
        parts
          .empty(h.div)
          .pipe(applySlot(config.slotProps?.empty, styles.description))
          .children(config.emptyLabel ?? "No results found."),
      ),
  });
};

export const fromCommand = (command: Keyboard.Binding): Item => ({
  value: command.id,
  label: command.label,
  command,
  ...(command.isDisabled === undefined ? {} : { isDisabled: command.isDisabled }),
});
