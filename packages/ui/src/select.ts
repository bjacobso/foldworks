import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { catalogStyles } from "./catalog.styles";
import { applyRoot, applySlot, type StyledConfig, type WithSlotProps } from "./catalog.shared";
import * as ReadOnlyValue from "./read-only-value";
import { fieldStyles } from "./styles";

export type ControlConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, "root"> &
  Readonly<{
    value: string;
    options: ReadonlyArray<Readonly<{ value: string; label: string }>>;
    onChange: (value: string) => Message;
    ariaLabel: string;
    isDisabled?: boolean;
    /** `"value"` shows the selected option's label as a read-only answer. */
    presentation?: ReadOnlyValue.Presentation;
  }>;

export const control = <Message>(
  config: ControlConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  if (config.presentation === "value") {
    const value = ReadOnlyValue.optionLabel(config.value, config.options);
    return ReadOnlyValue.view(
      {
        ...(config.attrs === undefined ? {} : { attrs: config.attrs }),
        ...(config.class === undefined ? {} : { class: config.class }),
        ...(config.modify === undefined ? {} : { modify: config.modify }),
        ...(config.sx === undefined ? {} : { sx: config.sx }),
        ...(config.slotProps?.root === undefined
          ? {}
          : { slotProps: { root: config.slotProps.root } }),
        ...(value === undefined ? {} : { value }),
        ariaLabel: config.ariaLabel,
      },
      h,
    );
  }
  let select = h.select
    .pipe(applyRoot(config, fieldStyles.control, fieldStyles.selectControl))
    .value(config.value)
    .attr("aria-label", config.ariaLabel)
    .on("change", ({ value }) => config.onChange(value));
  if (config.isDisabled === true) {
    select = select.disabled(true);
  }
  return select.children(
    ...config.options.map((option) =>
      h.option
        .attr("value", option.value)
        .selected(option.value === config.value)
        .children(option.label),
    ),
  );
};

export type Slot = "root" | "trigger" | "list" | "option";
export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    id: string;
    value: string;
    options: ReadonlyArray<Readonly<{ value: string; label: string; isDisabled?: boolean }>>;
    onChange: (value: string) => Message;
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => Message;
    ariaLabel: string;
    isDisabled?: boolean;
  }>;

/** @deprecated Use Stateful.Select for custom dropdowns, or control for a native select. */
export const view = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const selected = config.options.find((option) => option.value === config.value);
  return h.div.pipe(applyRoot(config)).children(
    h.button
      .pipe(applySlot(config.slotProps?.trigger, fieldStyles.control, catalogStyles.focusable))
      .attr("type", "button")
      .attr("aria-label", config.ariaLabel)
      .attr("aria-haspopup", "listbox")
      .attr("aria-expanded", `${config.isOpen}`)
      .attr("aria-controls", `${config.id}-listbox`)
      .disabled(config.isDisabled === true)
      .on("click", config.onOpenChange(!config.isOpen))
      .children(selected?.label ?? "Select an option"),
    config.isOpen
      ? h.div
          .pipe(applySlot(config.slotProps?.list, catalogStyles.floating, catalogStyles.menu))
          .id(`${config.id}-listbox`)
          .attr("role", "listbox")
          .attr("aria-label", config.ariaLabel)
          .children(
            ...config.options.map((option) =>
              h.button
                .pipe(
                  applySlot(
                    config.slotProps?.option,
                    catalogStyles.menuItem,
                    catalogStyles.focusable,
                  ),
                )
                .attr("type", "button")
                .attr("role", "option")
                .attr("aria-selected", `${option.value === config.value}`)
                .disabled(option.isDisabled === true)
                .on("click", config.onChange(option.value))
                .children(option.label),
            ),
          )
      : null,
  );
};
