import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { catalogStyles as styles } from "./catalog.styles";
import {
  countView,
  hasAdornments,
  optionAdornments,
  type AdornedOption,
  type AdornmentSlot,
} from "./adornments";
import {
  applyRoot,
  applySlot,
  applyStyled,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import * as ReadOnlyValue from "./read-only-value";
import { appendInlineStyle, applySx } from "./sx";

type ControlConfig<Message> = StyledConfig<Message> &
  Readonly<{
    id?: string;
    name?: string;
    value?: string;
    placeholder?: string;
    ariaLabel?: string;
    ariaLabelledBy?: string;
    isDisabled?: boolean;
    isReadOnly?: boolean;
    isRequired?: boolean;
    isInvalid?: boolean;
    /** `"value"` renders the answer as read-only text instead of a control. */
    presentation?: ReadOnlyValue.Presentation;
    /** Fires on every keystroke. */
    onInput?: (value: string) => Message;
    /** Fires when the user commits the value: on blur after an edit, or Enter in single-line inputs. */
    onChange?: (value: string) => Message;
  }>;

const forwardSlotProps = <Message>(config: StyledConfig<Message>): StyledConfig<Message> => ({
  ...(config.attrs === undefined ? {} : { attrs: config.attrs }),
  ...(config.class === undefined ? {} : { class: config.class }),
  ...(config.modify === undefined ? {} : { modify: config.modify }),
  ...(config.sx === undefined ? {} : { sx: config.sx }),
});

/** Password answers are masked with a fixed length so the value's length is not revealed. */
const maskedValue = (value: string | undefined, type: string | undefined) =>
  type === "password" && value !== undefined && value !== "" ? "••••••••" : value;

const controlValue = <Message>(
  config: ControlConfig<Message> & Readonly<{ type?: string }>,
  h: Html.H<Message>,
  isMultiline: boolean,
): View.Content<Message> => {
  const value = maskedValue(config.value, config.type);
  return ReadOnlyValue.view(
    {
      ...forwardSlotProps(config),
      ...(config.id === undefined ? {} : { id: config.id }),
      ...(value === undefined ? {} : { value }),
      ...(config.ariaLabel === undefined ? {} : { ariaLabel: config.ariaLabel }),
      ...(config.ariaLabelledBy === undefined ? {} : { ariaLabelledBy: config.ariaLabelledBy }),
      ...(config.name === undefined || config.isDisabled === true ? {} : { name: config.name }),
      ...(config.value === undefined ? {} : { formValue: config.value }),
      ...(config.isInvalid === undefined ? {} : { isInvalid: config.isInvalid }),
      isMultiline,
    },
    h,
  );
};

const input = <Message>(
  config: ControlConfig<Message> & Readonly<{ type?: string }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  if (config.presentation === "value") return controlValue(config, h, false);
  let el = h.input
    .pipe(applyStyled(config, styles.control, styles.focusable))
    .attr("type", config.type ?? "text");
  if (config.id !== undefined) el = el.id(config.id);
  if (config.name !== undefined) el = el.attr("name", config.name);
  if (config.value !== undefined) el = el.value(config.value);
  if (config.placeholder !== undefined) el = el.attr("placeholder", config.placeholder);
  if (config.ariaLabel !== undefined) el = el.attr("aria-label", config.ariaLabel);
  if (config.ariaLabelledBy !== undefined) el = el.attr("aria-labelledby", config.ariaLabelledBy);
  if (config.isDisabled !== undefined) el = el.disabled(config.isDisabled);
  if (config.isReadOnly === true) el = el.attr("readonly", "");
  if (config.isRequired === true) el = el.attr("required", "");
  if (config.isInvalid !== undefined) el = el.attr("aria-invalid", `${config.isInvalid}`);
  if (config.onInput !== undefined) {
    const onInput = config.onInput;
    el = el.on("input", ({ value }) => onInput(value));
  }
  if (config.onChange !== undefined) {
    const onChange = config.onChange;
    el = el.on("change", ({ value }) => onChange(value));
  }
  return el;
};

const textarea = <Message>(
  config: ControlConfig<Message> & Readonly<{ rows?: number }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  if (config.presentation === "value") return controlValue(config, h, true);
  let el = h.textarea.pipe(applyStyled(config, styles.control, styles.focusable, styles.textarea));
  if (config.id !== undefined) el = el.id(config.id);
  if (config.name !== undefined) el = el.attr("name", config.name);
  if (config.value !== undefined) el = el.value(config.value);
  if (config.placeholder !== undefined) el = el.attr("placeholder", config.placeholder);
  if (config.ariaLabel !== undefined) el = el.attr("aria-label", config.ariaLabel);
  if (config.ariaLabelledBy !== undefined) el = el.attr("aria-labelledby", config.ariaLabelledBy);
  if (config.isDisabled !== undefined) el = el.disabled(config.isDisabled);
  if (config.isReadOnly === true) el = el.attr("readonly", "");
  if (config.isRequired === true) el = el.attr("required", "");
  if (config.isInvalid !== undefined) el = el.attr("aria-invalid", `${config.isInvalid}`);
  if (config.rows !== undefined) el = el.attr("rows", String(config.rows));
  if (config.onInput !== undefined) {
    const onInput = config.onInput;
    el = el.on("input", ({ value }) => onInput(value));
  }
  if (config.onChange !== undefined) {
    const onChange = config.onChange;
    el = el.on("change", ({ value }) => onChange(value));
  }
  return el;
};

const label = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      for: string;
      children: Children<Message>;
      isDisabled?: boolean;
      /** Lets a `presentation: "value"` answer reference this label through `ariaLabelledBy`. */
      id?: string;
    }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  let el = h.label.pipe(applyStyled(config, styles.label)).attr("for", config.for);
  if (config.id !== undefined) el = el.id(config.id);
  if (config.isDisabled === true) el = el.attr("aria-disabled", "true");
  return el.children(...config.children);
};

type SelectOption = Readonly<{ value: string; label: string; isDisabled?: boolean }>;

const nativeSelect = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      value: string;
      options: ReadonlyArray<SelectOption>;
      ariaLabel: string;
      id?: string;
      name?: string;
      isDisabled?: boolean;
      isInvalid?: boolean;
      presentation?: ReadOnlyValue.Presentation;
      onChange?: (value: string) => Message;
    }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  if (config.presentation === "value") {
    const value = ReadOnlyValue.optionLabel(config.value, config.options);
    return ReadOnlyValue.view(
      {
        ...forwardSlotProps(config),
        ...(config.id === undefined ? {} : { id: config.id }),
        ...(value === undefined ? {} : { value }),
        ...(config.name === undefined || config.isDisabled === true ? {} : { name: config.name }),
        ...(config.isInvalid === undefined ? {} : { isInvalid: config.isInvalid }),
        ariaLabel: config.ariaLabel,
        formValue: config.value,
      },
      h,
    );
  }
  let el = h.select
    .pipe(applyStyled(config, styles.control, styles.focusable))
    .value(config.value)
    .attr("aria-label", config.ariaLabel);
  if (config.id !== undefined) el = el.id(config.id);
  if (config.name !== undefined) el = el.attr("name", config.name);
  if (config.isDisabled !== undefined) el = el.disabled(config.isDisabled);
  if (config.isInvalid !== undefined) el = el.attr("aria-invalid", `${config.isInvalid}`);
  if (config.onChange !== undefined) {
    const onChange = config.onChange;
    el = el.on("change", ({ value }) => onChange(value));
  }
  return el.children(
    ...config.options.map((option) => {
      let opt = h.option.attr("value", option.value).selected(option.value === config.value);
      if (option.isDisabled !== undefined) opt = opt.disabled(option.isDisabled);
      return opt.children(option.label);
    }),
  );
};

const inputGroup = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      control: View.Input<Message>;
      prefix?: Children<Message>;
      suffix?: Children<Message>;
    }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config, styles.inset, styles.inputGroup))
    .children(
      ...(config.prefix === undefined
        ? []
        : [h.div.pipe(applySx(styles.inputGroupAddon)).children(...config.prefix)]),
      h.div.pipe(applySx(styles.inputGroupControl)).children(config.control),
      ...(config.suffix === undefined
        ? []
        : [h.div.pipe(applySx(styles.inputGroupAddon)).children(...config.suffix)]),
    );

const inputGroupInput = <Message>(
  config: ControlConfig<Message> & Readonly<{ type?: string }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  let el = h.input
    .pipe(applyStyled(config, styles.control, styles.focusable, styles.inputGroupControl))
    .attr("type", config.type ?? "text");
  if (config.id !== undefined) el = el.id(config.id);
  if (config.name !== undefined) el = el.attr("name", config.name);
  if (config.value !== undefined) el = el.value(config.value);
  if (config.placeholder !== undefined) el = el.attr("placeholder", config.placeholder);
  if (config.ariaLabel !== undefined) el = el.attr("aria-label", config.ariaLabel);
  if (config.isDisabled !== undefined) el = el.disabled(config.isDisabled);
  if (config.isReadOnly === true) el = el.attr("readonly", "");
  if (config.onInput !== undefined) {
    const onInput = config.onInput;
    el = el.on("input", ({ value }) => onInput(value));
  }
  if (config.onChange !== undefined) {
    const onChange = config.onChange;
    el = el.on("change", ({ value }) => onChange(value));
  }
  return el;
};

const inputOtp = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      value: string;
      length?: number;
      ariaLabel?: string;
      isDisabled?: boolean;
      onInput?: (value: string) => Message;
    }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const length = config.length ?? 6;
  let el = appendInlineStyle(h.input.pipe(applySx(styles.control, styles.focusable)), {
    fontFamily: "ui-monospace, monospace",
    letterSpacing: "0.65em",
    width: `${length * 2.25}rem`,
  })
    .value(config.value)
    .attr("aria-label", config.ariaLabel ?? "One-time password")
    .attr("inputmode", "numeric")
    .attr("autocomplete", "one-time-code")
    .attr("maxlength", String(length));
  if (config.isDisabled !== undefined) el = el.disabled(config.isDisabled);
  if (config.onInput !== undefined) {
    const onInput = config.onInput;
    el = el.on("input", ({ value }) => onInput(value.replace(/\D/g, "").slice(0, length)));
  }
  return h.div.pipe(applyStyled(config, styles.otp)).children(el);
};

type RadioOption<Value extends string> = Readonly<{
  value: Value;
  label: string;
  description?: string;
  isDisabled?: boolean;
}>;

const radioGroup = <Message, Value extends string>(
  config: StyledConfig<Message> &
    Readonly<{
      name: string;
      value?: Value;
      options: ReadonlyArray<RadioOption<Value>>;
      ariaLabel: string;
      isDisabled?: boolean;
      /** `"value"` shows the selected option's label as a read-only answer. */
      presentation?: ReadOnlyValue.Presentation;
      onChange: (value: Value) => Message;
    }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  if (config.presentation === "value") {
    const value = ReadOnlyValue.optionLabel(config.value, config.options);
    return ReadOnlyValue.view(
      {
        ...forwardSlotProps(config),
        ...(value === undefined ? {} : { value }),
        ...(config.value === undefined ? {} : { formValue: config.value }),
        ariaLabel: config.ariaLabel,
        // Native radios only submit a checked value.
        ...(config.value === undefined || config.isDisabled === true ? {} : { name: config.name }),
      },
      h,
    );
  }
  let fieldset = h.fieldset
    .pipe(applyStyled(config, styles.radioGroup))
    .attr("aria-label", config.ariaLabel);
  if (config.isDisabled === true) fieldset = fieldset.disabled(true);
  return fieldset.children(
    ...config.options.map((option) => {
      let radio = h.input
        .pipe(applySx(styles.radioControl, styles.focusable))
        .attr("type", "radio")
        .attr("name", config.name)
        .value(option.value)
        .checked(option.value === config.value)
        .on("change", () => config.onChange(option.value));
      if (option.isDisabled === true) radio = radio.disabled(true);
      return h.label
        .pipe(applySx(styles.radioItem))
        .children(
          radio,
          h.span.children(
            option.label,
            ...(option.description === undefined
              ? []
              : [h.span.pipe(applySx(styles.description)).children(option.description)]),
          ),
        );
    }),
  );
};

const slider = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      value: number;
      min?: number;
      max?: number;
      step?: number;
      ariaLabel: string;
      isDisabled?: boolean;
      onChange: (value: number) => Message;
    }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  let el = h.input
    .pipe(applyStyled(config, styles.range, styles.focusable))
    .attr("type", "range")
    .value(String(config.value))
    .attr("aria-label", config.ariaLabel)
    .attr("min", String(config.min ?? 0))
    .attr("max", String(config.max ?? 100))
    .attr("step", String(config.step ?? 1))
    .on("input", ({ value }) => config.onChange(Number(value)));
  if (config.isDisabled === true) el = el.disabled(true);
  return el;
};

export type ToggleSlot = "root" | "count";

export type ToggleConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, ToggleSlot> &
  Readonly<{
    label: string;
    isPressed: boolean;
    onToggle: (isPressed: boolean) => Message;
    isDisabled?: boolean;
    /** Trailing count for filter chips, for example matching rows. */
    count?: number | string;
    /** Accessible replacement for the visible count, for example "0 journeys". */
    countLabel?: string;
  }>;

const toggle = <Message>(
  config: ToggleConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  let btn = h.button
    .pipe(
      applyRoot(
        config,
        styles.toggle,
        styles.focusable,
        config.count !== undefined && styles.withAdornments,
        config.isPressed && styles.togglePressed,
        config.isDisabled === true && styles.toggleDisabled,
      ),
    )
    .attr("type", "button")
    .attr("aria-pressed", `${config.isPressed}`)
    .on("click", config.onToggle(!config.isPressed));
  if (config.isDisabled === true) btn = btn.disabled(true);
  return btn.children(
    config.label,
    ...(config.count === undefined
      ? []
      : [countView<Message>(config.count, config.countLabel, config.slotProps?.count, h)]),
  );
};

export type ToggleGroupOption<Value extends string, Message = never> = AdornedOption<Message> &
  Readonly<{
    value: Value;
    label: string;
    isDisabled?: boolean;
  }>;

export type ToggleGroupSlot = "root" | "item" | AdornmentSlot;

export type ToggleGroupConfig<Message, Value extends string> = StyledConfig<Message> &
  WithSlotProps<Message, ToggleGroupSlot> &
  Readonly<{
    values: ReadonlyArray<Value>;
    options: ReadonlyArray<ToggleGroupOption<Value, Message>>;
    ariaLabel: string;
    multiple?: boolean;
    onChange: (values: ReadonlyArray<Value>) => Message;
  }>;

const toggleGroup = <Message, Value extends string>(
  config: ToggleGroupConfig<Message, Value>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyRoot(config, styles.inset, styles.group))
    .attr("role", "group")
    .attr("aria-label", config.ariaLabel)
    .children(
      ...config.options.map((option, index) => {
        const isPressed = config.values.includes(option.value);
        const nextValues =
          config.multiple === true
            ? isPressed
              ? config.values.filter((value) => value !== option.value)
              : [...config.values, option.value]
            : [option.value];
        let btn = h.button
          .pipe(
            applySlot(
              config.slotProps?.item,
              styles.toggle,
              styles.groupConnected,
              index === 0 && styles.groupFirst,
              index === config.options.length - 1 && styles.groupLast,
              hasAdornments(option) && styles.withAdornments,
              isPressed && styles.togglePressed,
              option.needsAttention === true && styles.toggleAttention,
              option.isDisabled === true && styles.toggleDisabled,
            ),
          )
          .attr("type", "button")
          .attr("aria-pressed", `${isPressed}`);
        if (option.needsAttention === true) btn = btn.attr("data-attention", "true");
        if (option.isDisabled === true) {
          btn = btn.disabled(true);
        } else {
          btn = btn.on("click", config.onChange(nextValues));
        }
        return btn.children(
          option.label,
          ...optionAdornments<Message>(option, config.slotProps, h),
        );
      }),
    );

const buttonGroup = <Message>(
  config: StyledConfig<Message> & Readonly<{ children: Children<Message>; ariaLabel?: string }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  let root = h.div.pipe(applyStyled(config, styles.group)).attr("role", "group");
  if (config.ariaLabel !== undefined) root = root.attr("aria-label", config.ariaLabel);
  return root.children(...config.children);
};

const form = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      children: Children<Message>;
      onSubmit: Message;
      ariaLabel?: string;
    }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  let root = h.form.pipe(applyStyled(config)).on("submit", config.onSubmit);
  if (config.ariaLabel !== undefined) root = root.attr("aria-label", config.ariaLabel);
  return root.children(...config.children);
};

export const ButtonGroup = { view: buttonGroup } as const;
export const Form = { view: form } as const;
export const Input = { view: input } as const;
export const InputGroup = { view: inputGroup, input: inputGroupInput } as const;
export const InputOtp = { view: inputOtp } as const;
export const Label = { view: label } as const;
export const NativeSelect = { view: nativeSelect } as const;
export const RadioGroup = { view: radioGroup } as const;
export const Slider = { view: slider } as const;
export const Textarea = { view: textarea } as const;
export const Toggle = { view: toggle } as const;
export const ToggleGroup = { view: toggleGroup } as const;
