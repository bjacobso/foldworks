import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Field, Input } from "effect/ui/kit";

import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import * as Description from "./description";
import * as ReadOnlyValue from "./read-only-value";
import { fieldStyles } from "./styles";
import { appendInlineStyle } from "./sx";

export type Slot =
  | "root"
  | "label"
  | "controlWrapper"
  | "control"
  | "startAdornment"
  | "endAdornment"
  | "description";

export type KeyboardModifiers = Html.KeyPayload;

type StyledFieldConfig<Message> = StyledConfig<Message> & WithSlotProps<Message, Slot>;

export type GroupConfig<Message> = StyledFieldConfig<Message> &
  Readonly<{ children: Children<Message> }>;

export const group = <Message>(
  h: Html.H<Message>,
  config: GroupConfig<Message>,
): View.Content<Message> =>
  h.div.pipe(applyRoot(config, fieldStyles.root)).children(...config.children);

export type ViewConfig<Message> = StyledFieldConfig<Message> &
  Readonly<{
    id: string;
    label: string;
    children: Children<Message>;
    description?: string;
    error?: string;
    isRequired?: boolean;
    isDisabled?: boolean;
  }>;

export const view = <Message>(
  h: Html.H<Message>,
  config: ViewConfig<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyRoot(config, fieldStyles.root))
    .attr("data-invalid", config.error === undefined ? "false" : "true")
    .attr("data-disabled", config.isDisabled === true ? "true" : "false")
    .children(
      h.label
        .attr("for", config.id)
        .pipe(applySlot(config.slotProps?.label, fieldStyles.label))
        .children(...labelContent(config)),
      ...config.children,
      Description.view(
        h,
        config.error ?? config.description,
        (el) => el.attr("id", `${config.id}-description`),
        applySlot(
          config.slotProps?.description,
          fieldStyles.description,
          config.error !== undefined && fieldStyles.error,
        ),
      ),
    );

type CommonFields = Readonly<{
  id: string;
  label: string;
  description?: string;
  error?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  /** `"value"` renders the answer as read-only text under the label instead of a control. */
  presentation?: ReadOnlyValue.Presentation;
  density?: "default" | "compact";
}>;

type TextControlFields<Message> = Readonly<{
  startAdornment?: Children<Message>;
  endAdornment?: Children<Message>;
  onKeyDown?: (key: string, modifiers: KeyboardModifiers) => Message;
}>;

type CommonConfig<Message> = StyledFieldConfig<Message> & CommonFields;
type TextControlConfig<Message> = CommonConfig<Message> & TextControlFields<Message>;

const labelContent = (config: CommonFields): ReadonlyArray<string> => [
  config.label,
  ...(config.isRequired === true ? [" ", "*"] : []),
];

const supportingText = (config: CommonFields) => config.error ?? config.description;

/** Label, read-only answer, and supporting text sharing the field's ids and slots. */
const valueField = <Message>(
  h: Html.H<Message>,
  config: CommonConfig<Message>,
  answer: Pick<ReadOnlyValue.ViewConfig<Message>, "value" | "formValue" | "name" | "isMultiline">,
): View.Content<Message> => {
  const labelId = `${config.id}-label`;
  const descriptionId = `${config.id}-description`;
  const { name, ...visibleAnswer } = answer;
  return h.div.pipe(applyRoot(config, fieldStyles.root)).children(
    h.span
      .attr("id", labelId)
      .pipe(applySlot(config.slotProps?.label, fieldStyles.label))
      .children(...labelContent(config)),
    ReadOnlyValue.view(h, {
      ...visibleAnswer,
      ...(name === undefined || config.isDisabled === true ? {} : { name }),
      ...(config.slotProps?.control === undefined
        ? {}
        : { slotProps: { root: config.slotProps.control } }),
      ...(config.density === undefined ? {} : { density: config.density }),
      id: config.id,
      ariaLabelledBy: labelId,
      ariaDescribedBy: descriptionId,
      isInvalid: config.error !== undefined,
    }),
    Description.view(
      h,
      supportingText(config),
      (el) => el.attr("id", descriptionId),
      applySlot(
        config.slotProps?.description,
        fieldStyles.description,
        config.error !== undefined && fieldStyles.error,
      ),
    ),
  );
};

const hasAdornments = <Message>(config: TextControlFields<Message>) =>
  config.startAdornment !== undefined || config.endAdornment !== undefined;

const adornment = <Message>(
  h: Html.H<Message>,
  side: "start" | "end",
  config: TextControlConfig<Message>,
): View.Content<Message> | undefined => {
  const children = side === "start" ? config.startAdornment : config.endAdornment;
  if (children === undefined) return undefined;
  const slot = side === "start" ? config.slotProps?.startAdornment : config.slotProps?.endAdornment;
  return h.span.pipe(applySlot(slot, fieldStyles.adornment)).children(...children);
};

const adornmentChildren = <Message>(
  h: Html.H<Message>,
  side: "start" | "end",
  config: TextControlConfig<Message>,
): ReadonlyArray<View.Content<Message>> => {
  const child = adornment(h, side, config);
  return child === undefined ? [] : [child];
};

const fieldSupportingView = <Message>(
  h: Html.H<Message>,
  config: CommonConfig<Message>,
  field: {
    readonly description: View.Part<string, [], never>;
    readonly error: <B extends View.PartTarget<string>>(
      element: B,
    ) => ReturnType<B["attr"]> | undefined;
  },
): View.Input<Message> => {
  if (config.error !== undefined) {
    return field
      .error(
        h.p.pipe(
          applySlot(config.slotProps?.description, fieldStyles.description, fieldStyles.error),
        ),
      )
      ?.children(config.error);
  }
  if (config.description !== undefined) {
    return field
      .description(h.p.pipe(applySlot(config.slotProps?.description, fieldStyles.description)))
      .children(config.description);
  }
  return undefined;
};

export type InputConfig<Message> = TextControlConfig<Message> &
  Readonly<{
    value?: string;
    placeholder?: string;
    type?: string;
    name?: string;
    onInput?: (value: string) => Message;
    /** Fires when the user commits the value: on blur after an edit, or Enter. */
    onChange?: (value: string) => Message;
  }>;

export const input = <Message>(
  h: Html.H<Message>,
  config: InputConfig<Message>,
): View.Content<Message> => {
  if (config.presentation === "value") {
    return valueField(h, config, {
      ...(config.value === undefined
        ? {}
        : {
            value: config.type === "password" && config.value !== "" ? "••••••••" : config.value,
            formValue: config.value,
          }),
      ...(config.name === undefined ? {} : { name: config.name }),
    });
  }
  return Field(h, {
    key: config.id,
    props: {
      id: config.id,
      ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
      ...(config.error === undefined ? {} : { invalid: true }),
      described: config.error === undefined && config.description !== undefined,
    },
    view: (field) => {
      let control = Input(h, {
        element: field.control(h.input),
        props: {
          value: config.value ?? "",
          ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
        },
        ...(config.onInput === undefined
          ? {}
          : { onUpdate: ({ value }) => config.onInput!(value) }),
      }).pipe(
        applySlot(
          config.slotProps?.control,
          fieldStyles.control,
          hasAdornments(config) && fieldStyles.controlInWrapper,
          config.density === "compact" && fieldStyles.compact,
          !hasAdornments(config) && config.error !== undefined && fieldStyles.invalid,
        ),
      );
      if (config.placeholder !== undefined)
        control = control.attr("placeholder", config.placeholder);
      if (config.type !== undefined) control = control.attr("type", config.type);
      if (config.name !== undefined) control = control.attr("name", config.name);
      if (config.isReadOnly === true) control = control.attr("readonly", "");
      if (config.onKeyDown !== undefined) {
        const onKeyDown = config.onKeyDown;
        control = control.on("keydown", (event) => onKeyDown(event.key, event));
      }
      if (
        config.onChange !== undefined &&
        config.isDisabled !== true &&
        config.isReadOnly !== true
      ) {
        const onChange = config.onChange;
        control = control.on("change", ({ value }) => onChange(value));
      }

      const wrapped: View.Content<Message> = hasAdornments(config)
        ? h.div
            .pipe(
              applySlot(
                config.slotProps?.controlWrapper,
                fieldStyles.controlWrapper,
                config.error !== undefined && fieldStyles.invalid,
              ),
            )
            .children(
              ...adornmentChildren(h, "start", config),
              control,
              ...adornmentChildren(h, "end", config),
            )
        : control;

      return field
        .root(h.div.pipe(applyRoot(config, fieldStyles.root)))
        .children(
          field
            .label(h.label.pipe(applySlot(config.slotProps?.label, fieldStyles.label)))
            .children(...labelContent(config)),
          wrapped,
          fieldSupportingView(h, config, field),
        );
    },
  });
};

export type TextareaConfig<Message> = TextControlConfig<Message> &
  Readonly<{
    value?: string;
    placeholder?: string;
    rows?: number;
    minRows?: number;
    name?: string;
    onInput?: (value: string) => Message;
    /** Fires when the user commits the value on blur after an edit. */
    onChange?: (value: string) => Message;
  }>;

export const textarea = <Message>(
  h: Html.H<Message>,
  config: TextareaConfig<Message>,
): View.Content<Message> => {
  if (config.minRows !== undefined && (!Number.isInteger(config.minRows) || config.minRows < 1)) {
    throw new Error("Field textarea minRows must be a positive integer.");
  }
  if (config.presentation === "value") {
    return valueField(h, config, {
      ...(config.value === undefined ? {} : { value: config.value }),
      ...(config.name === undefined ? {} : { name: config.name }),
      isMultiline: true,
    });
  }
  return Field(h, {
    key: config.id,
    props: {
      id: config.id,
      ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
      ...(config.error === undefined ? {} : { invalid: true }),
      described: config.error === undefined && config.description !== undefined,
    },
    view: (field) => {
      let control = field
        .control(h.textarea)
        .pipe(
          applySlot(
            config.slotProps?.control,
            fieldStyles.control,
            fieldStyles.textarea,
            hasAdornments(config) && fieldStyles.controlInWrapper,
            !hasAdornments(config) && config.error !== undefined && fieldStyles.invalid,
          ),
        );
      if (config.value !== undefined) control = control.value(config.value);
      if (config.placeholder !== undefined)
        control = control.attr("placeholder", config.placeholder);
      if (config.rows !== undefined) control = control.attr("rows", String(config.rows));
      if (config.name !== undefined) control = control.attr("name", config.name);
      if (config.isReadOnly === true) control = control.attr("readonly", "");
      if (config.minRows !== undefined) {
        control = appendInlineStyle(control, {
          minHeight: `calc(${config.minRows} * 1.5em + 20px)`,
        });
      }
      if (
        config.onInput !== undefined &&
        config.isDisabled !== true &&
        config.isReadOnly !== true
      ) {
        const onInput = config.onInput;
        control = control.on("input", ({ value }) => onInput(value));
      }
      if (config.onKeyDown !== undefined) {
        const onKeyDown = config.onKeyDown;
        control = control.on("keydown", (event) => onKeyDown(event.key, event));
      }
      if (
        config.onChange !== undefined &&
        config.isDisabled !== true &&
        config.isReadOnly !== true
      ) {
        const onChange = config.onChange;
        control = control.on("change", ({ value }) => onChange(value));
      }

      const wrapped: View.Content<Message> = hasAdornments(config)
        ? h.div
            .pipe(
              applySlot(
                config.slotProps?.controlWrapper,
                fieldStyles.controlWrapper,
                fieldStyles.textareaWrapper,
                config.error !== undefined && fieldStyles.invalid,
              ),
            )
            .children(
              ...adornmentChildren(h, "start", config),
              control,
              ...adornmentChildren(h, "end", config),
            )
        : control;

      return field
        .root(h.div.pipe(applyRoot(config, fieldStyles.root)))
        .children(
          field
            .label(h.label.pipe(applySlot(config.slotProps?.label, fieldStyles.label)))
            .children(...labelContent(config)),
          wrapped,
          fieldSupportingView(h, config, field),
        );
    },
  });
};

export type SelectConfig<Message> = CommonConfig<Message> &
  Readonly<{
    value?: string;
    options: ReadonlyArray<Readonly<{ value: string; label: string }>>;
    name?: string;
    onChange?: (value: string) => Message;
  }>;

export const select = <Message>(
  h: Html.H<Message>,
  config: SelectConfig<Message>,
): View.Content<Message> => {
  if (config.presentation === "value") {
    const value = ReadOnlyValue.optionLabel(config.value, config.options);
    return valueField(h, config, {
      ...(value === undefined ? {} : { value }),
      ...(config.value === undefined ? {} : { formValue: config.value }),
      ...(config.name === undefined ? {} : { name: config.name }),
    });
  }
  return Field(h, {
    key: config.id,
    props: {
      id: config.id,
      ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
      ...(config.error === undefined ? {} : { invalid: true }),
      described: config.error === undefined && config.description !== undefined,
    },
    view: (field) => {
      let control = field
        .control(h.select)
        .pipe(
          applySlot(
            config.slotProps?.control,
            fieldStyles.control,
            config.density === "compact" && fieldStyles.compact,
            config.error !== undefined && fieldStyles.invalid,
          ),
        );
      if (config.value !== undefined) control = control.value(config.value);
      if (config.name !== undefined) control = control.attr("name", config.name);
      if (config.onChange !== undefined && config.isDisabled !== true) {
        const onChange = config.onChange;
        control = control.on("change", ({ value }) => onChange(value));
      }

      return field.root(h.div.pipe(applyRoot(config, fieldStyles.root))).children(
        field
          .label(h.label.pipe(applySlot(config.slotProps?.label, fieldStyles.label)))
          .children(...labelContent(config)),
        control.children(
          ...config.options.map((option) =>
            h.option
              .attr("value", option.value)
              .selected(option.value === config.value)
              .children(option.label),
          ),
        ),
        fieldSupportingView(h, config, field),
      );
    },
  });
};
