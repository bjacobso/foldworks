import { Check, ChevronsUpDown } from "@lucide/icons";
import type { Component, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import {
  Combobox as KitCombobox,
  type ComboboxChangeReason,
  type ComboboxHighlightReason,
} from "effect/ui/kit";

import { applyRoot, applySlot, type StyledConfig, type WithSlotProps } from "../catalog.shared";
import { catalogStyles } from "../catalog.styles";
import * as Icon from "../icon";
import { statefulStyles as styles } from "../stateful.styles";
import { fieldStyles } from "../styles";
import { applySx } from "../sx";
import * as Layer from "./layer";

export { Combobox as Headless, makeCombobox, makeComboboxFilter } from "effect/ui/kit";
export type {
  ComboboxChangeReason as ChangeReason,
  ComboboxEvents as Events,
  ComboboxFilterMode as FilterMode,
  ComboboxHighlightReason as HighlightReason,
  ComboboxInteraction as Interaction,
  ComboboxItem as HeadlessItem,
  ComboboxProps as Props,
  ComboboxValue as Value,
} from "effect/ui/kit";

export type Parts = Component.Headless.Parts<typeof KitCombobox>;

export type OptionItem<Value extends string> = Readonly<{
  value: Value;
  label: string;
  keywords?: ReadonlyArray<string>;
  group?: string;
  isDisabled?: boolean;
}>;

export type Slot =
  | "root"
  | "inputGroup"
  | "input"
  | "trigger"
  | "backdrop"
  | "panel"
  | "list"
  | "group"
  | "groupLabel"
  | "separator"
  | "item"
  | "empty";

export type ViewConfig<Message, Value extends string = string> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    key?: string;
    open: boolean;
    options: ReadonlyArray<OptionItem<Value>>;
    value?: Value | ReadonlyArray<Value> | null;
    multiple?: boolean;
    query: string;
    placeholder?: string;
    emptyLabel?: string;
    ariaLabel: string;
    isDisabled?: boolean;
    isReadOnly?: boolean;
    isInvalid?: boolean;
    required?: boolean;
    name?: string;
    form?: string;
    id?: string;
    modal?: boolean;
    openOnFocus?: boolean;
    shouldFilter?: boolean;
    autoHighlight?: boolean;
    loopFocus?: boolean;
    anchor?: Layer.PositionerOptions;
    onOpen?: (reason: ComboboxChangeReason) => Message | undefined;
    onClose?: (reason: ComboboxChangeReason) => Message | undefined;
    onSelect?: (
      value: Value | ReadonlyArray<Value> | null,
      reason: ComboboxChangeReason,
    ) => Message | undefined;
    onInputChange?: (inputValue: string, reason: ComboboxChangeReason) => Message | undefined;
    onHighlight?: (
      value: Value | null,
      index: number,
      reason: ComboboxHighlightReason,
    ) => Message | undefined;
    onSettled?: (open: boolean) => Message | undefined;
  }>;

export const score = (option: OptionItem<string>, query: string): number => {
  const search = query.trim().toLocaleLowerCase();
  if (search === "") return 1;
  const values = [option.label, ...(option.keywords ?? [])].map((value) =>
    value.toLocaleLowerCase(),
  );
  if (values.some((value) => value === search)) return 4;
  if (values.some((value) => value.startsWith(search))) return 3;
  if (values.some((value) => value.split(/\s+/).some((word) => word.startsWith(search)))) return 2;
  return values.some((value) => value.includes(search)) ? 1 : 0;
};

export const filterOptions = <Value extends string>(
  options: ReadonlyArray<OptionItem<Value>>,
  query: string,
): ReadonlyArray<OptionItem<Value>> =>
  options
    .map((option, index) => ({ option, index, rank: score(option, query) }))
    .filter(({ rank }) => rank > 0)
    .sort((a, b) => b.rank - a.rank || a.index - b.index)
    .map(({ option }) => option);

/** Styled combobox backed by `effect/ui/kit`'s headless `Combobox`. */
export const view = <Message, Value extends string = string>(
  config: ViewConfig<Message, Value>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const position = Layer.anchor(config.anchor);
  const filtered =
    config.shouldFilter === false ? config.options : filterOptions(config.options, config.query);
  const allItems = config.options.map((option) => ({
    value: option.value,
    label: option.label,
    ...(option.isDisabled === undefined ? {} : { disabled: option.isDisabled }),
    ...(option.group === undefined ? {} : { group: option.group }),
  }));
  const filteredItems = filtered.map((option) => ({
    value: option.value,
    label: option.label,
    ...(option.isDisabled === undefined ? {} : { disabled: option.isDisabled }),
    ...(option.group === undefined ? {} : { group: option.group }),
  }));

  const isSelectedValue = (selected: string | ReadonlyArray<string> | null, value: string) =>
    Array.isArray(selected) ? selected.includes(value) : selected === value;

  return KitCombobox(h, {
    ...(config.key === undefined ? {} : { key: config.key }),
    props: {
      ...position,
      open: config.open,
      inputValue: config.query,
      items: allItems,
      filter: "none",
      filteredItems,
      value: config.value ?? null,
      ...(config.multiple === undefined ? {} : { multiple: config.multiple }),
      placeholder: config.placeholder ?? "Search…",
      ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
      ...(config.isReadOnly === undefined ? {} : { readOnly: config.isReadOnly }),
      ...(config.required === undefined ? {} : { required: config.required }),
      ...(config.name === undefined ? {} : { name: config.name }),
      ...(config.form === undefined ? {} : { form: config.form }),
      ...(config.id === undefined ? {} : { id: config.id }),
      ...(config.modal === undefined ? {} : { modal: config.modal }),
      ...(config.openOnFocus === undefined ? {} : { openOnInputClick: config.openOnFocus }),
      ...(config.autoHighlight === undefined ? {} : { autoHighlight: config.autoHighlight }),
      ...(config.loopFocus === undefined ? {} : { loopFocus: config.loopFocus }),
    },
    onEmit: {
      RequestedOpen: ({ reason }) => config.onOpen?.(reason),
      RequestedClose: ({ reason }) => config.onClose?.(reason),
      Picked: ({ value, reason }) =>
        config.onSelect?.(value as Value | ReadonlyArray<Value> | null, reason),
      RequestedInputValue: ({ inputValue, reason }) => config.onInputChange?.(inputValue, reason),
      Highlighted: ({ value, index, reason }) =>
        config.onHighlight?.(value as Value | null, index, reason),
      Settled: ({ open }) => config.onSettled?.(open),
    },
    view: (parts) => {
      let input = parts
        .input(h.input)
        .attr("aria-label", config.ariaLabel)
        .pipe(
          applySlot(
            config.slotProps?.input,
            fieldStyles.control,
            catalogStyles.focusable,
            styles.comboboxInput,
            config.isInvalid === true && fieldStyles.invalid,
          ),
        );
      if (config.isInvalid === true) {
        input = input.attr("aria-invalid", "true");
      }

      const renderItem = (item: {
        readonly value: string;
        readonly label: string;
        readonly disabled?: boolean | undefined;
      }) => {
        const isActive = parts.highlighted === item.value;
        const isSelected = isSelectedValue(parts.selected, item.value);
        return parts
          .item({ element: h.div, value: item.value })
          .pipe(
            applySlot(
              config.slotProps?.item,
              catalogStyles.menuItem,
              styles.selectItem,
              isActive && styles.activeItem,
              isSelected && styles.selectedItem,
              item.disabled === true && styles.disabled,
            ),
          )
          .children(
            h.span
              .pipe(applySx(styles.selectButton))
              .children(
                item.label,
                parts
                  .itemIndicator({ element: h.span, value: item.value })
                  ?.children(Icon.view({ icon: Check, size: 14 }, h)),
              ),
          );
      };

      const renderItems = (): ReadonlyArray<View.Content<Message>> => {
        if (parts.groups.length === 0) {
          return parts.items.map(renderItem);
        }
        const nodes: Array<View.Content<Message>> = [];
        parts.groups.forEach((group, index) => {
          if (index > 0) {
            nodes.push(
              parts
                .separator(h.div)
                .pipe(applySlot(config.slotProps?.separator, styles.menuSeparator)),
            );
          }
          const groupKey = group.key ?? "";
          if (groupKey === "") {
            nodes.push(...group.items.map(renderItem));
          } else {
            nodes.push(
              parts
                .group({ element: h.div, group: groupKey })
                .pipe(applySlot(config.slotProps?.group, styles.menuGroup))
                .children(
                  parts
                    .groupLabel({ element: h.div, group: groupKey })
                    .pipe(applySlot(config.slotProps?.groupLabel, catalogStyles.menuLabel))
                    .children(groupKey),
                  ...group.items.map(renderItem),
                ),
            );
          }
        });
        return nodes;
      };

      return h.div.pipe(applyRoot(config, styles.comboboxRoot)).children(
        parts
          .inputGroup(h.div)
          .pipe(applySlot(config.slotProps?.inputGroup, styles.comboboxInputWrapper))
          .children(
            input,
            parts
              .trigger(h.button)
              .pipe(
                applySlot(
                  config.slotProps?.trigger,
                  styles.comboboxButton,
                  catalogStyles.focusable,
                ),
              )
              .children(
                parts.icon(h.span).children(Icon.view({ icon: ChevronsUpDown, size: 14 }, h)),
              ),
          ),
        parts.backdrop(h.div).pipe(applySlot(config.slotProps?.backdrop, styles.layerBackdrop)),
        parts.positioner(h.div).children(
          parts
            .popup(h.div)
            .pipe(
              applySlot(
                config.slotProps?.panel,
                styles.layerPanel,
                styles.transition,
                styles.comboboxContent,
              ),
            )
            .children(
              parts
                .empty(h.div)
                .pipe(applySlot(config.slotProps?.empty, catalogStyles.description))
                .children(config.emptyLabel ?? "No results found."),
              parts
                .list(h.div)
                .pipe(applySlot(config.slotProps?.list, styles.comboboxScroll))
                .children(...renderItems()),
            ),
        ),
      );
    },
  });
};
