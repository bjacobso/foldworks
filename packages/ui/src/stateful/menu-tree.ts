import * as Keyboard from "@foldworks/keyboard";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Menu as KitMenu, type MenuChangeReason } from "effect/ui/kit";

import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "../catalog.shared";
import { desktopStyles as styles } from "../desktop.styles";
import { applySx } from "../sx";
import * as Layer from "./layer";

export { ContextMenu as HeadlessContextMenu, Menu as HeadlessMenu } from "effect/ui/kit";
export type {
  ContextMenuEvents,
  ContextMenuParts,
  ContextMenuProps,
  MenuChangeReason as ChangeReason,
} from "effect/ui/kit";

export type Item<Id extends string = string> = Readonly<{
  id: Id;
  label: string;
  children?: ReadonlyArray<Item<Id>>;
  isDisabled?: boolean;
  kind?: "checkbox" | "radio";
  isChecked?: boolean;
  command?: Keyboard.Binding<Id>;
}>;

export type Slot = "root" | "trigger" | "backdrop" | "panel" | "item";

export type ViewConfig<Message, Id extends string = string, R = never> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    key?: string;
    open: boolean;
    /** Active submenu path when nested menus are controlled by the parent. */
    openPath?: ReadonlyArray<string>;
    items: ReadonlyArray<Item<Id>>;
    label: string;
    context?: boolean;
    trigger?: Children<Message, R>;
    platform?: Keyboard.Platform;
    anchor?: Layer.PositionerOptions;
    onOpen?: (path: ReadonlyArray<string>) => Message | undefined;
    onClose?: (path: ReadonlyArray<string>, reason: MenuChangeReason) => Message | undefined;
    onSelect?: (id: Id, isChecked: boolean) => Message | undefined;
  }>;

export const itemsAt = <Id extends string>(
  items: ReadonlyArray<Item<Id>>,
  ancestors: ReadonlyArray<string>,
): ReadonlyArray<Item<Id>> =>
  ancestors.reduce<ReadonlyArray<Item<Id>>>(
    (list, id) => list.find((item) => item.id === id)?.children ?? [],
    items,
  );

const isItemDisabled = <Id extends string>(item: Item<Id>): boolean =>
  item.isDisabled === true || item.command?.isDisabled === true;

const toKitItems = <Id extends string>(items: ReadonlyArray<Item<Id>>) =>
  items.map((item) => ({
    value: item.id,
    label: item.label,
    ...(isItemDisabled(item) ? { disabled: true } : {}),
    ...(item.isChecked === undefined ? {} : { checked: item.isChecked }),
  }));

/** Styled cascading menu / context menu backed by `effect/ui/kit`'s headless `Menu`. */
export const view = <Message, Id extends string = string, R = never>(
  config: ViewConfig<Message, Id, R>,
  h: Html.H<Message>,
): View.Content<Message, R> => {
  const openPath = config.openPath ?? [];
  const platform = config.platform ?? "other";
  const baseKey = config.key ?? "menu-tree";

  const renderItemContent = (item: Item<Id>): ReadonlyArray<View.Input<Message, R>> => [
    h.span.attr("aria-hidden", "true").children(item.kind ? (item.isChecked ? "✓" : "○") : ""),
    item.label,
    ...(item.command === undefined
      ? []
      : [
          h.kbd
            .pipe(applySx(styles.muted))
            .children(Keyboard.display(item.command.shortcut, platform)),
        ]),
    h.span.attr("aria-hidden", "true").children(item.children ? "›" : ""),
  ];

  const renderLevel = (
    items: ReadonlyArray<Item<Id>>,
    ancestors: ReadonlyArray<string>,
    label: string,
    parentItem?: Item<Id>,
  ): View.Content<Message, R> => {
    const isRoot = ancestors.length === 0;
    const levelOpen = isRoot ? config.open : ancestors.every((id, index) => openPath[index] === id);
    const levelKey = isRoot ? baseKey : `${baseKey}:${ancestors.join("/")}`;

    return KitMenu(h, {
      key: levelKey,
      props: {
        ...(isRoot ? Layer.anchor(config.anchor) : {}),
        open: levelOpen,
        items: toKitItems(items),
        ...(parentItem === undefined ? {} : { parentItem: parentItem.id }),
      },
      onEmit: {
        RequestedOpen: () => config.onOpen?.(ancestors),
        RequestedClose: ({ reason }) => config.onClose?.(ancestors, reason),
        Picked: ({ value, checked }) => {
          const picked = items.find((item) => item.id === value);
          if (picked === undefined || picked.children !== undefined) return undefined;
          const id = (picked.command?.id ?? picked.id) as Id;
          const nextChecked = picked.kind === "radio" || (checked ?? !picked.isChecked);
          return config.onSelect?.(id, nextChecked);
        },
        Highlighted: () => undefined,
        RequestedQuery: () => undefined,
        Settled: () => undefined,
      },
      view: (parts) => {
        const triggerNode =
          parentItem !== undefined
            ? parts
                .submenuTrigger(h.div)
                .pipe(applySlot(config.slotProps?.item, styles.button, styles.row))
                .children(...renderItemContent(parentItem))
            : config.context === true
              ? parts
                  .contextTrigger(h.div)
                  .attr("aria-label", config.label)
                  .pipe(applySlot(config.slotProps?.trigger, styles.button))
                  .children(...(config.trigger ?? [config.label]))
              : parts
                  .trigger({ element: h.button })
                  .attr("aria-label", config.label)
                  .pipe(applySlot(config.slotProps?.trigger, styles.button))
                  .children(...(config.trigger ?? [config.label]));

        const popupNode = parts.positioner(h.div).children(
          parts
            .popup(h.div)
            .attr("aria-label", label)
            .pipe(applySlot(config.slotProps?.panel, styles.menu, styles.column))
            .children(
              ...items.map((item) => {
                if (item.children !== undefined) {
                  return renderLevel(item.children, [...ancestors, item.id], item.label, item);
                }
                const isActive = parts.highlighted === item.id;
                const basePart =
                  item.kind === "checkbox"
                    ? parts.checkboxItem({ element: h.div, value: item.id, closeOnClick: false })
                    : item.kind === "radio"
                      ? parts.radioItem({ element: h.div, value: item.id, closeOnClick: false })
                      : parts.item({ element: h.div, value: item.id });

                let row = basePart.pipe(
                  applySlot(
                    config.slotProps?.item,
                    styles.button,
                    styles.row,
                    isActive && styles.selected,
                  ),
                );
                if (item.command !== undefined) {
                  row = row.attr(
                    "aria-keyshortcuts",
                    Keyboard.aria(item.command.shortcut, platform),
                  );
                }
                return row.children(...renderItemContent(item));
              }),
            ),
        );

        const content = [
          triggerNode,
          ...(isRoot ? [parts.backdrop(h.div).pipe(applySlot(config.slotProps?.backdrop))] : []),
          popupNode,
        ];

        return isRoot
          ? h.div.pipe(applyRoot(config, styles.column)).children(...content)
          : h.div.children(...content);
      },
    });
  };

  return renderLevel(config.items, [], config.label);
};
