import { Minus, Plus } from "@lucide/icons";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import * as Icon from "./icon";
import { applyRoot, applySlot, type StyledConfig, type WithSlotProps } from "./catalog.shared";
import { catalogStyles } from "./catalog.styles";
import { primitiveStyles as styles } from "./primitive.styles";
import * as ReadOnlyValue from "./read-only-value";

const decimalPlaces = (value: number): number => {
  const text = String(value).toLocaleLowerCase();
  if (text.includes("e-")) return Number(text.split("e-")[1] ?? 0);
  return text.includes(".") ? (text.split(".")[1]?.length ?? 0) : 0;
};

export const normalize = (
  value: number,
  config: Readonly<{ min?: number; max?: number; step?: number }> = {},
): number => {
  const bounded = Math.min(config.max ?? Infinity, Math.max(config.min ?? -Infinity, value));
  const precision = Math.max(decimalPlaces(config.step ?? 1), decimalPlaces(config.min ?? 0));
  return Number(bounded.toFixed(Math.min(12, precision)));
};

export const stepValue = (
  value: number | undefined,
  direction: -1 | 1,
  config: Readonly<{ min?: number; max?: number; step?: number }> = {},
): number => {
  const step = Number.isFinite(config.step) && (config.step ?? 0) > 0 ? (config.step ?? 1) : 1;
  const origin = value ?? (direction > 0 ? (config.min ?? 0) : (config.max ?? 0));
  return normalize(origin + direction * step, config);
};

export type Slot =
  | "root"
  | "label"
  | "control"
  | "decrement"
  | "input"
  | "increment"
  | "description";

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    id: string;
    value?: number;
    onChange: (value: number | undefined) => Message;
    label?: string;
    ariaLabel?: string;
    description?: string;
    min?: number;
    max?: number;
    step?: number;
    name?: string;
    placeholder?: string;
    isDisabled?: boolean;
    isReadOnly?: boolean;
    isRequired?: boolean;
    isInvalid?: boolean;
    /** `"value"` shows the number as a read-only answer, without stepper buttons. */
    presentation?: ReadOnlyValue.Presentation;
    /** Formats the read-only answer, for example with `Intl.NumberFormat`. Defaults to `String`. */
    formatValue?: (value: number) => string;
  }>;

const valueView = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const labelId = `${config.id}-label`;
  const descriptionId = `${config.id}-description`;
  return h.div.pipe(applyRoot(config, styles.numberRoot)).children(
    ...(config.label === undefined
      ? []
      : [
          h.span
            .id(labelId)
            .pipe(applySlot(config.slotProps?.label, catalogStyles.label))
            .children(config.label, ...(config.isRequired === true ? [" *"] : [])),
        ]),
    ReadOnlyValue.view(
      {
        ...(config.value === undefined
          ? {}
          : {
              value: (config.formatValue ?? String)(config.value),
              formValue: String(config.value),
            }),
        ...(config.label !== undefined || config.ariaLabel === undefined
          ? {}
          : { ariaLabel: config.ariaLabel }),
        ...(config.label === undefined ? {} : { ariaLabelledBy: labelId }),
        ...(config.description === undefined ? {} : { ariaDescribedBy: descriptionId }),
        ...(config.name === undefined || config.isDisabled === true ? {} : { name: config.name }),
        ...(config.isInvalid === undefined ? {} : { isInvalid: config.isInvalid }),
        ...(config.slotProps?.input === undefined
          ? {}
          : { slotProps: { root: config.slotProps.input } }),
        id: config.id,
      },
      h,
    ),
    ...(config.description === undefined
      ? []
      : [
          h.p
            .id(descriptionId)
            .pipe(applySlot(config.slotProps?.description, catalogStyles.description))
            .children(config.description),
        ]),
  );
};

export const view = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  if (config.label === undefined && config.ariaLabel === undefined) {
    throw new Error("NumberField requires label or ariaLabel.");
  }
  if (config.presentation === "value") return valueView(config, h);
  const descriptionId = `${config.id}-description`;
  const canDecrease =
    config.value === undefined || config.min === undefined || config.value > config.min;
  const canIncrease =
    config.value === undefined || config.max === undefined || config.value < config.max;

  let input = h.input
    .pipe(
      applySlot(
        config.slotProps?.input,
        catalogStyles.control,
        catalogStyles.focusable,
        styles.numberInput,
      ),
    )
    .id(config.id)
    .attr("type", "number")
    .attr("inputmode", "decimal")
    .attr("step", String(config.step ?? 1))
    .disabled(config.isDisabled === true)
    .attr("aria-invalid", `${config.isInvalid === true}`)
    .on("input", ({ value: raw }) => {
      const parsed = raw.trim() === "" ? undefined : Number(raw);
      return config.onChange(
        parsed === undefined || !Number.isFinite(parsed) ? undefined : normalize(parsed, config),
      );
    });

  if (config.value !== undefined) input = input.value(String(config.value));
  if (config.label === undefined) input = input.attr("aria-label", config.ariaLabel ?? "Number");
  if (config.description !== undefined) input = input.attr("aria-describedby", descriptionId);
  if (config.name !== undefined) input = input.attr("name", config.name);
  if (config.placeholder !== undefined) input = input.attr("placeholder", config.placeholder);
  if (config.min !== undefined) input = input.attr("min", String(config.min));
  if (config.max !== undefined) input = input.attr("max", String(config.max));
  if (config.isReadOnly === true) input = input.attr("readonly", "");
  if (config.isRequired === true) input = input.attr("required", "");

  return h.div.pipe(applyRoot(config, styles.numberRoot)).children(
    ...(config.label === undefined
      ? []
      : [
          h.label
            .attr("for", config.id)
            .pipe(applySlot(config.slotProps?.label, catalogStyles.label))
            .children(config.label, ...(config.isRequired === true ? [" *"] : [])),
        ]),
    h.div.pipe(applySlot(config.slotProps?.control, styles.numberControl)).children(
      h.button
        .pipe(
          applySlot(
            config.slotProps?.decrement,
            styles.numberButton,
            styles.numberButtonStart,
            catalogStyles.focusable,
          ),
        )
        .attr("type", "button")
        .attr("aria-label", `Decrease ${config.label ?? config.ariaLabel}`)
        .disabled(config.isDisabled === true || config.isReadOnly === true || !canDecrease)
        .on("click", config.onChange(stepValue(config.value, -1, config)))
        .children(Icon.view({ icon: Minus, size: 14 }, h)),
      input,
      h.button
        .pipe(
          applySlot(
            config.slotProps?.increment,
            styles.numberButton,
            styles.numberButtonEnd,
            catalogStyles.focusable,
          ),
        )
        .attr("type", "button")
        .attr("aria-label", `Increase ${config.label ?? config.ariaLabel}`)
        .disabled(config.isDisabled === true || config.isReadOnly === true || !canIncrease)
        .on("click", config.onChange(stepValue(config.value, 1, config)))
        .children(Icon.view({ icon: Plus, size: 14 }, h)),
    ),
    ...(config.description === undefined
      ? []
      : [
          h.p
            .id(descriptionId)
            .pipe(applySlot(config.slotProps?.description, catalogStyles.description))
            .children(config.description),
        ]),
  );
};

export const NumberField = { view, normalize, stepValue } as const;
