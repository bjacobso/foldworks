import * as Keyboard from "@foldworks/keyboard";
import type { Component, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Menu as KitMenu, type MenuChangeReason, type MenuHighlightReason } from "effect/ui/kit";

import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "../catalog.shared";
import { catalogStyles } from "../catalog.styles";
import { statefulStyles as styles } from "../stateful.styles";
import { applySx } from "../sx";
import * as Layer from "./layer";

export { Menu as Headless, MenuTrigger } from "effect/ui/kit";
export type {
  MenuChangeReason as ChangeReason,
  MenuEvents as Events,
  MenuFilterMode as FilterMode,
  MenuHighlightReason as HighlightReason,
  MenuInteraction as Interaction,
  MenuItem as HeadlessItem,
  MenuProps as Props,
  MenuQueryReason as QueryReason,
} from "effect/ui/kit";

export type Parts = Component.Headless.Parts<typeof KitMenu>;

export type Item<Value extends string, Message = never, R = never> = Readonly<{
  value: Value;
  label: string;
  media?: Children<Message, R>;
  shortcut?: string;
  command?: Keyboard.Binding<Value>;
  group?: string;
  isDisabled?: boolean;
  isDestructive?: boolean;
  closeOnClick?: boolean;
}>;

export type Slot =
  | "root"
  | "trigger"
  | "backdrop"
  | "panel"
  | "group"
  | "groupLabel"
  | "separator"
  | "item";

export type ViewConfig<Message, Value extends string = string, R = never> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    key?: string;
    open: boolean;
    items: ReadonlyArray<Item<Value, Message, R>>;
    trigger: Children<Message, R>;
    ariaLabel?: string;
    platform?: Keyboard.Platform;
    isDisabled?: boolean;
    modal?: boolean;
    loopFocus?: boolean;
    openOnHover?: boolean;
    delay?: number;
    closeDelay?: number;
    anchor?: Layer.PositionerOptions;
    onOpen?: (triggerId: string | null, reason: MenuChangeReason) => Message | undefined;
    onClose?: (reason: MenuChangeReason) => Message | undefined;
    onPick?: (value: Value, checked?: boolean) => Message | undefined;
    onHighlight?: (value: Value | null, reason: MenuHighlightReason) => Message | undefined;
    onSettled?: (open: boolean) => Message | undefined;
  }>;

/** Styled menu backed by `effect/ui/kit`'s headless `Menu`. */
export const view = <Message, Value extends string = string, R = never>(
  h: Html.H<Message>,
  config: ViewConfig<Message, Value, R>,
): View.Content<Message, R> => {
  const position = Layer.anchor(config.anchor);
  const groups = new Map<string, Array<Item<Value, Message, R>>>();
  for (const item of config.items) {
    const groupKey = item.group ?? "";
    const existing = groups.get(groupKey);
    if (existing === undefined) {
      groups.set(groupKey, [item]);
    } else {
      existing.push(item);
    }
  }
  const groupEntries = [...groups.entries()];

  return KitMenu(h, {
    ...(config.key === undefined ? {} : { key: config.key }),
    props: {
      ...position,
      open: config.open,
      items: config.items.map((item) => ({
        value: item.value,
        label: item.label,
        ...(item.isDisabled === undefined ? {} : { disabled: item.isDisabled }),
      })),
      ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
      ...(config.modal === undefined ? {} : { modal: config.modal }),
      ...(config.loopFocus === undefined ? {} : { loopFocus: config.loopFocus }),
      ...(config.openOnHover === undefined ? {} : { openOnHover: config.openOnHover }),
      ...(config.delay === undefined ? {} : { delay: config.delay }),
      ...(config.closeDelay === undefined ? {} : { closeDelay: config.closeDelay }),
    },
    onEmit: {
      RequestedOpen: ({ triggerId, reason }) => config.onOpen?.(triggerId, reason),
      RequestedClose: ({ reason }) => config.onClose?.(reason),
      Picked: ({ value, checked }) => config.onPick?.(value as Value, checked),
      Highlighted: ({ value, reason }) => config.onHighlight?.(value as Value | null, reason),
      RequestedQuery: () => undefined,
      Settled: ({ open }) => config.onSettled?.(open),
    },
    view: (parts) => {
      let popup = parts
        .popup(h.div)
        .pipe(
          applySlot(
            config.slotProps?.panel,
            styles.layerPanel,
            styles.transition,
            styles.menuContent,
            catalogStyles.menu,
          ),
        );
      if (config.ariaLabel !== undefined) {
        popup = popup.attr("aria-label", config.ariaLabel);
      }

      const renderItem = (item: Item<Value, Message, R>) => {
        const isActive = parts.highlighted === item.value;
        let row = parts
          .item({
            element: h.div,
            value: item.value,
            ...(item.closeOnClick === undefined ? {} : { closeOnClick: item.closeOnClick }),
          })
          .pipe(
            applySlot(
              config.slotProps?.item,
              catalogStyles.menuItem,
              styles.selectItem,
              isActive && styles.activeItem,
              item.isDisabled === true && styles.disabled,
              item.isDestructive === true && styles.destructiveItem,
            ),
          );

        let content = h.span.pipe(applySx(styles.selectButton));
        if (item.command !== undefined) {
          content = content.attr(
            "aria-keyshortcuts",
            Keyboard.aria(item.command.shortcut, config.platform ?? "other"),
          );
        }

        return row.children(
          content.children(
            ...(item.media ?? []),
            item.label,
            ...(item.command !== undefined
              ? [
                  h.kbd
                    .pipe(applySx(styles.menuShortcut))
                    .children(Keyboard.display(item.command.shortcut, config.platform ?? "other")),
                ]
              : item.shortcut === undefined
                ? []
                : [h.span.pipe(applySx(styles.menuShortcut)).children(item.shortcut)]),
          ),
        );
      };

      const renderGroups = (): ReadonlyArray<View.Content<Message, R>> => {
        if (groupEntries.length === 1 && groupEntries[0]?.[0] === "") {
          return groupEntries[0][1].map(renderItem);
        }
        const nodes: Array<View.Content<Message, R>> = [];
        groupEntries.forEach(([groupName, entries], index) => {
          if (index > 0) {
            nodes.push(
              parts
                .separator(h.div)
                .pipe(applySlot(config.slotProps?.separator, styles.menuSeparator)),
            );
          }
          if (groupName === "") {
            nodes.push(...entries.map(renderItem));
          } else {
            nodes.push(
              parts
                .group({ element: h.div, group: groupName })
                .pipe(applySlot(config.slotProps?.group, styles.menuGroup))
                .children(
                  parts
                    .groupLabel({ element: h.div, group: groupName })
                    .pipe(applySlot(config.slotProps?.groupLabel, catalogStyles.menuLabel))
                    .children(groupName),
                  ...entries.map(renderItem),
                ),
            );
          }
        });
        return nodes;
      };

      return h.div.pipe(applyRoot(config, styles.layerRoot)).children(
        parts
          .trigger({ element: h.button })
          .pipe(applySlot(config.slotProps?.trigger, catalogStyles.toggle, catalogStyles.focusable))
          .children(h.span.pipe(applySx(styles.selectButton)).children(...config.trigger)),
        parts.backdrop(h.div).pipe(applySlot(config.slotProps?.backdrop, styles.layerBackdrop)),
        parts.positioner(h.div).children(popup.children(...renderGroups())),
      );
    },
  });
};

export const fromCommand = <Value extends string>(
  command: Keyboard.Binding<Value>,
): Item<Value> => ({
  value: command.id,
  label: command.label,
  command,
  ...(command.isDisabled === undefined ? {} : { isDisabled: command.isDisabled }),
});

export * as Nested from "./menu-tree";
