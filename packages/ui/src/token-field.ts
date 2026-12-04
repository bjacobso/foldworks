import { Check, ChevronsUpDown } from "@lucide/icons";
import { Effect, Schema as S } from "effect";
import { Command, UiSchema, type View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Combobox as KitCombobox } from "effect/ui/kit";

import { catalogStyles } from "./catalog.styles";
import { desktopStyles as styles } from "./desktop.styles";
import * as Icon from "./icon";
import { statefulStyles } from "./stateful.styles";
import { fieldStyles } from "./styles";
import { applySx } from "./sx";
import * as Tag from "./tag";
import { GuardComposition } from "./text-interaction";

export type OptionItem<Value extends string = string> = Readonly<{
  value: Value;
  label: string;
  keywords?: ReadonlyArray<string>;
  group?: string;
  isDisabled?: boolean;
}>;

export const Model = S.Struct({
  id: S.String,
  isOpen: S.Boolean,
  inputValue: S.String,
  active: S.NullOr(S.String),
  error: S.String,
});
export type Model = typeof Model.Type;

export const Message = UiSchema.TaggedEnum({
  Opened: {},
  Closed: {},
  ChangedInput: { value: S.String },
  Picked: { values: S.Array(S.String) },
  Pasted: { text: S.String },
  Removed: { value: S.String },
  Navigated: { key: S.String },
  Activated: { value: S.String },
  Focused: {},
});
export type Message = typeof Message.Type;

export const OutMessage = UiSchema.TaggedEnum({
  Changed: { values: S.Array(S.String) },
});
export type OutMessage = typeof OutMessage.Type;

export type UpdateResult = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Issued<Message, never, any, any>>;
  outMessage?: OutMessage;
}>;

export type Config = Readonly<{
  values: ReadonlyArray<string>;
  options: ReadonlyArray<OptionItem<string>>;
  delimiters?: ReadonlyArray<string>;
  trim?: boolean;
  deduplicate?: (value: string) => string;
  validate?: (value: string) => string | undefined;
  maxCount?: number;
  allowCustom?: boolean;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  shouldFilter?: boolean;
}>;

export const init = (id: string): Model => ({
  id,
  isOpen: false,
  inputValue: "",
  active: null,
  error: "",
});

export const tokenize = (text: string, config: Config): ReadonlyArray<string> => {
  let parts = [text];
  for (const delimiter of config.delimiters ?? [",", ";", "\n"])
    if (delimiter) parts = parts.flatMap((part) => part.split(delimiter));
  return parts.map((value) => (config.trim === false ? value : value.trim())).filter(Boolean);
};

/** Atomic paste: invalid batches do not partially change application data. */
export const add = (
  values: ReadonlyArray<string>,
  candidates: ReadonlyArray<string>,
  config: Config,
): Readonly<{ values: ReadonlyArray<string>; error: string }> => {
  const next = [...values];
  const identity = config.deduplicate ?? ((value: string) => value);
  for (const candidate of candidates) {
    const value = config.trim === false ? candidate : candidate.trim();
    if (!value || next.some((existing) => identity(existing) === identity(value))) continue;
    const option = config.options.find((option) => option.value === value);
    const error = option?.isDisabled
      ? `${value} is unavailable.`
      : !option && !config.allowCustom
        ? `${value} is not an available option.`
        : config.validate?.(value);
    if (error) return { values, error };
    next.push(value);
  }
  return next.length > (config.maxCount ?? Infinity)
    ? { values, error: `Choose at most ${config.maxCount} values.` }
    : { values: next, error: "" };
};

const Focus = Command.make(
  "FocusTokenField",
  { args: { id: S.String, value: S.NullOr(S.String) } },
  ({ id, value }) =>
    Effect.sync(() => {
      if (typeof document === "undefined") return;
      const selector =
        value === null
          ? `#${CSS.escape(id)} input[role=combobox]`
          : `#${CSS.escape(id)} [data-token="${encodeURIComponent(value)}"] button`;
      const el = document.querySelector(selector);
      if (el instanceof HTMLElement) el.focus();
    }).pipe(Effect.as(Message.Focused())),
);

const focus = (model: Model) => [Focus.make({ id: model.id, value: model.active })];

export const update = (model: Model, message: Message, config: Config): UpdateResult => {
  const blocked = config.isDisabled || config.isReadOnly;
  const changed = (candidates: ReadonlyArray<string>): UpdateResult => {
    const result = add(config.values, candidates, config);
    return {
      model: {
        ...model,
        active: null,
        error: result.error,
        inputValue: result.error ? model.inputValue : "",
      },
      ...(!result.error ? { outMessage: OutMessage.Changed({ values: result.values }) } : {}),
    };
  };
  switch (message._tag) {
    case "Focused":
      return { model };
    case "Opened":
      return { model: { ...model, isOpen: true, active: null } };
    case "Closed":
      return { model: { ...model, isOpen: false } };
    case "ChangedInput":
      return { model: { ...model, inputValue: message.value, active: null } };
    case "Picked": {
      if (blocked) return { model };
      const added = message.values.filter((value) => !config.values.includes(value));
      if (added.length > 0) return changed(added);
      return {
        model: { ...model, active: null, error: "" },
        outMessage: OutMessage.Changed({ values: message.values }),
      };
    }
    case "Pasted":
      return blocked ? { model } : changed(tokenize(message.text, config));
    case "Removed": {
      if (blocked) return { model };
      const next = { ...model, active: null, error: "" };
      return {
        model: next,
        commands: focus(next),
        outMessage: OutMessage.Changed({
          values: config.values.filter((value) => value !== message.value),
        }),
      };
    }
    case "Activated": {
      const next = { ...model, active: message.value };
      return { model: next, commands: focus(next) };
    }
    case "Navigated": {
      if (blocked) return { model };
      if ((message.key === "Backspace" || message.key === "Delete") && model.active)
        return update(model, Message.Removed({ value: model.active }), config);
      const index =
        model.active === null ? config.values.length : config.values.indexOf(model.active);
      const active =
        message.key === "ArrowRight"
          ? (config.values[index + 1] ?? null)
          : (config.values[Math.max(0, index - 1)] ?? null);
      const next = { ...model, active };
      return { model: next, commands: focus(next) };
    }
  }
};

export const view = <ParentMessage>(
  config: Config &
    Readonly<{
      model: Model;
      label: string;
      name?: string;
      toParentMessage: (message: Message) => ParentMessage;
    }>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const { model, toParentMessage: send } = config;
  const options = [...config.options];
  const query = model.inputValue.trim();
  if (config.allowCustom && query && !options.some((option) => option.value === query))
    options.push({ value: query, label: `Add “${query}”` });
  const blocked = config.isDisabled || config.isReadOnly;

  return h.div
    .onMount(GuardComposition())
    .id(model.id)
    .pipe(applySx(styles.column))
    .on("paste", ({ text }) => (blocked ? undefined : send(Message.Pasted({ text }))), {
      preventDefault: true,
    })
    .on(
      "keydown",
      ({ key }) =>
        !blocked &&
        (!model.inputValue || model.active !== null) &&
        ["ArrowLeft", "ArrowRight", "Backspace", "Delete"].includes(key)
          ? send(Message.Navigated({ key }))
          : undefined,
      { preventDefault: true },
    )
    .children(
      h.div
        .attr("role", "group")
        .attr("aria-label", `${config.label} selected values`)
        .pipe(applySx(styles.row, styles.wrap))
        .children(
          ...config.values.map((value) =>
            Tag.view(
              {
                label: config.options.find((option) => option.value === value)?.label ?? value,
                isSelected: model.active === value,
                isDisabled: config.isDisabled === true,
                attrs: { "data-token": encodeURIComponent(value) },
                ...(!blocked
                  ? {
                      onRemove: send(Message.Removed({ value })),
                      onSelect: send(Message.Activated({ value })),
                    }
                  : {}),
              },
              h,
            ),
          ),
        ),
      KitCombobox(h, {
        key: `${model.id}-suggestions`,
        props: {
          open: model.isOpen,
          inputValue: model.inputValue,
          multiple: true,
          value: config.values,
          items: options.map((option) => ({
            value: option.value,
            label: option.label,
            ...(option.isDisabled === undefined ? {} : { disabled: option.isDisabled }),
            ...(option.group === undefined ? {} : { group: option.group }),
          })),
          filter: config.shouldFilter === false ? "none" : "contains",
          placeholder: "Search…",
          ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
          ...(config.isReadOnly === undefined ? {} : { readOnly: config.isReadOnly }),
        },
        onEmit: (event) => {
          switch (event._tag) {
            case "RequestedOpen":
              return send(Message.Opened());
            case "RequestedClose":
              return send(Message.Closed());
            case "RequestedInputValue":
              return send(Message.ChangedInput({ value: event.inputValue }));
            case "Picked": {
              const values = Array.isArray(event.value)
                ? [...event.value]
                : event.value === null
                  ? []
                  : [event.value];
              return send(Message.Picked({ values }));
            }
            default:
              return undefined;
          }
        },
        view: (parts) =>
          h.div.pipe(applySx(statefulStyles.comboboxRoot)).children(
            parts.inputGroup(h.div.pipe(applySx(statefulStyles.comboboxInputWrapper))).children(
              parts.input(
                h.input
                  .pipe(
                    applySx(
                      fieldStyles.control,
                      catalogStyles.focusable,
                      statefulStyles.comboboxInput,
                      Boolean(model.error) && fieldStyles.invalid,
                    ),
                  )
                  .attr("aria-label", config.label)
                  .attr("aria-describedby", `${model.id}-status`)
                  .attr("aria-invalid", Boolean(model.error) ? "true" : "false")
                  .disabled(config.isDisabled === true),
              ),
              parts
                .trigger(
                  h.button.pipe(applySx(statefulStyles.comboboxButton, catalogStyles.focusable)),
                )
                .children(Icon.view({ icon: ChevronsUpDown, size: 14 }, h)),
            ),
            parts.mounted
              ? parts.positioner(h.div).children(
                  parts
                    .popup(
                      h.div.pipe(
                        applySx(
                          statefulStyles.layerPanel,
                          statefulStyles.transition,
                          statefulStyles.comboboxContent,
                        ),
                      ),
                    )
                    .children(
                      parts.list(h.div.pipe(applySx(statefulStyles.comboboxScroll))).children(
                        ...parts.items.map((item) => {
                          const isSelected = config.values.includes(item.value);
                          const isActive = parts.highlighted === item.value;
                          return parts
                            .item({
                              value: item.value,
                              element: h.div.pipe(
                                applySx(
                                  catalogStyles.menuItem,
                                  statefulStyles.selectItem,
                                  isActive && statefulStyles.activeItem,
                                  isSelected && statefulStyles.selectedItem,
                                  item.disabled === true && statefulStyles.disabled,
                                ),
                              ),
                            })
                            .children(
                              h.span
                                .pipe(applySx(statefulStyles.selectButton))
                                .children(
                                  item.label,
                                  isSelected ? Icon.view({ icon: Check, size: 14 }, h) : null,
                                ),
                            );
                        }),
                      ),
                    ),
                )
              : null,
          ),
      }),
      ...(config.name && !config.isDisabled
        ? config.values.map((value) =>
            h.input.attr("type", "hidden").attr("name", config.name!).value(value),
          )
        : []),
      h.p
        .id(`${model.id}-status`)
        .attr("role", "status")
        .pipe(applySx(model.error ? styles.error : styles.muted))
        .children(
          model.error ||
            "Choose suggestions or paste values. Use Left or Backspace in an empty field to select a tag.",
        ),
    );
};
