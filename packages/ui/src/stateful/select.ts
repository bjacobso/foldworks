import { Check, ChevronDown } from "@lucide/icons";
import type { Component, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Select as KitSelect, type SelectChangeReason } from "effect/ui/kit";

import { applyRoot, applySlot, type StyledConfig, type WithSlotProps } from "../catalog.shared";
import { catalogStyles } from "../catalog.styles";
import * as Icon from "../icon";
import { statefulStyles as styles } from "../stateful.styles";
import { fieldStyles } from "../styles";
import { applySx } from "../sx";
import * as Layer from "./layer";

export { Select as Headless, makeSelect } from "effect/ui/kit";
export type {
  SelectChangeReason as ChangeReason,
  SelectEvents as Events,
  SelectInteraction as Interaction,
  SelectItem as HeadlessItem,
  SelectProps as Props,
  SelectValue as Value,
} from "effect/ui/kit";

export type Parts = Component.Headless.Parts<typeof KitSelect>;

export type SelectOption<Value extends string> = Readonly<{
  value: Value;
  label: string;
  isDisabled?: boolean;
}>;

export type Slot = "root" | "trigger" | "backdrop" | "panel" | "item";

export type ViewConfig<Message, Value extends string = string> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    key?: string;
    open: boolean;
    options: ReadonlyArray<SelectOption<Value>>;
    value?: Value | null;
    placeholder?: string;
    ariaLabel: string;
    isDisabled?: boolean;
    isReadOnly?: boolean;
    isInvalid?: boolean;
    required?: boolean;
    name?: string;
    form?: string;
    id?: string;
    modal?: boolean;
    alignItemWithTrigger?: boolean;
    anchor?: Layer.PositionerOptions;
    onOpen?: (reason: SelectChangeReason) => Message | undefined;
    onClose?: (reason: SelectChangeReason) => Message | undefined;
    onSelect?: (value: Value | null, reason: SelectChangeReason) => Message | undefined;
    onSettled?: (open: boolean) => Message | undefined;
  }>;

/** Styled select backed by `effect/ui/kit`'s headless `Select`. */
export const view = <Message, Value extends string = string>(
  h: Html.H<Message>,
  config: ViewConfig<Message, Value>,
): View.Content<Message> => {
  const position = Layer.anchor({
    side: "bottom",
    align: "start",
    sideOffset: 4,
    ...config.anchor,
  });
  const selected = config.options.find((option) => option.value === config.value);

  return KitSelect(h, {
    ...(config.key === undefined ? {} : { key: config.key }),
    props: {
      ...position,
      open: config.open,
      items: config.options.map((option) => ({
        value: option.value,
        label: option.label,
        ...(option.isDisabled === undefined ? {} : { disabled: option.isDisabled }),
      })),
      value: config.value ?? null,
      placeholder: config.placeholder ?? "Select an option",
      ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
      ...(config.isReadOnly === undefined ? {} : { readOnly: config.isReadOnly }),
      ...(config.required === undefined ? {} : { required: config.required }),
      ...(config.name === undefined ? {} : { name: config.name }),
      ...(config.form === undefined ? {} : { form: config.form }),
      ...(config.id === undefined ? {} : { id: config.id }),
      ...(config.modal === undefined ? {} : { modal: config.modal }),
      ...(config.alignItemWithTrigger === undefined
        ? {}
        : { alignItemWithTrigger: config.alignItemWithTrigger }),
    },
    onEmit: {
      RequestedOpen: ({ reason }) => config.onOpen?.(reason),
      RequestedClose: ({ reason }) => config.onClose?.(reason),
      Picked: ({ value, reason }) =>
        config.onSelect?.(typeof value === "string" ? (value as Value) : null, reason),
      Settled: ({ open }) => config.onSettled?.(open),
    },
    view: (parts) => {
      let trigger = parts
        .trigger(h.button)
        .attr("aria-label", config.ariaLabel)
        .pipe(
          applySlot(
            config.slotProps?.trigger,
            fieldStyles.control,
            styles.selectButton,
            config.isInvalid === true && fieldStyles.invalid,
          ),
        );
      if (config.isInvalid === true) {
        trigger = trigger.attr("aria-invalid", "true");
      }

      return h.div.pipe(applyRoot(config, styles.selectRoot)).children(
        trigger.children(
          parts.value(h.span).children(selected?.label ?? config.placeholder ?? "Select an option"),
          parts.icon(h.span).children(Icon.view(h, { icon: ChevronDown, size: 14 })),
        ),
        parts.backdrop(h.div).pipe(applySlot(config.slotProps?.backdrop, styles.selectBackdrop)),
        parts.positioner(h.div).children(
          parts
            .popup(h.div)
            .pipe(
              applySlot(
                config.slotProps?.panel,
                catalogStyles.floating,
                catalogStyles.menu,
                styles.selectContent,
                styles.transition,
              ),
            )
            .children(
              ...config.options.map((option) => {
                const isActive = parts.highlighted === option.value;
                const isSelected = parts.selected === option.value;
                return parts
                  .item({ element: h.div, value: option.value })
                  .pipe(
                    applySlot(
                      config.slotProps?.item,
                      catalogStyles.menuItem,
                      styles.selectItem,
                      isActive && styles.activeItem,
                      isSelected && styles.selectedItem,
                      option.isDisabled === true && styles.disabled,
                    ),
                  )
                  .children(
                    h.span
                      .pipe(applySx(styles.selectButton))
                      .children(
                        parts.itemText(h.div).children(option.label),
                        parts
                          .itemIndicator({ element: h.span, value: option.value })
                          ?.children(Icon.view(h, { icon: Check, size: 14 })),
                      ),
                  );
              }),
            ),
        ),
      );
    },
  });
};
