import { Effect, Schema as S } from "effect";
import { Command, UiSchema, type View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { GuardComposition } from "./text-interaction";
import { applySx } from "./sx";
import { desktopStyles as styles } from "./desktop.styles";

export const Model = S.Struct({
  id: S.String,
  mode: S.Literals(["view", "edit"]),
  draft: S.String,
  error: S.String,
});
export type Model = typeof Model.Type;

export const Message = UiSchema.TaggedEnum({
  Started: {},
  Changed: { value: S.String },
  Committed: { returnFocus: S.Boolean },
  Cancelled: { returnFocus: S.Boolean },
  Blurred: {},
  Focused: {},
});
export type Message = typeof Message.Type;

export const OutMessage = UiSchema.TaggedEnum({
  Committed: { value: S.String },
  Cancelled: {},
});
export type OutMessage = typeof OutMessage.Type;

export type Policy = Readonly<{
  value: string;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  isPending?: boolean;
  validate?: (value: string) => string | undefined;
  blur?: "commit" | "cancel" | "keep";
  enter?: "commit" | "newline" | "mod-enter";
  escape?: "cancel" | "keep";
  multiline?: boolean;
}>;

export type UpdateResult = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message>>;
  outMessage?: OutMessage;
}>;

export const init = (id: string): Model => ({
  id,
  mode: "view",
  draft: "",
  error: "",
});

export const Focus = Command.make(
  "FocusEditableText",
  { args: { id: S.String, select: S.Boolean } },
  ({ id, select }) =>
    Effect.sync(() => {
      if (typeof document === "undefined") return;
      const target = document.getElementById(id);
      if (target instanceof HTMLElement) {
        target.focus();
      }
      if (select && (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
        target.select();
      }
    }).pipe(Effect.as(Message.Focused())),
);

const focus = (model: Model, enabled: boolean): ReadonlyArray<Command.Command<Message>> =>
  enabled
    ? [
        Focus.make({
          id: `${model.id}-${model.mode}`,
          select: model.mode === "edit",
        }),
      ]
    : [];

export const update = (model: Model, message: Message, policy: Policy): UpdateResult => {
  if (message._tag === "Focused") return { model };
  if (policy.isDisabled || policy.isReadOnly || policy.isPending) return { model };
  switch (message._tag) {
    case "Started": {
      const next: Model = {
        ...model,
        mode: "edit",
        draft: policy.value,
        error: "",
      };
      return { model: next, commands: focus(next, true) };
    }
    case "Changed":
      return {
        model: model.mode === "edit" ? { ...model, draft: message.value, error: "" } : model,
      };
    case "Blurred":
      return policy.blur === "keep"
        ? { model }
        : update(
            model,
            policy.blur === "cancel"
              ? Message.Cancelled({ returnFocus: false })
              : Message.Committed({ returnFocus: false }),
            policy,
          );
    case "Cancelled": {
      if (model.mode !== "edit") return { model };
      const next: Model = {
        ...model,
        mode: "view",
        draft: policy.value,
        error: "",
      };
      return {
        model: next,
        commands: focus(next, message.returnFocus),
        outMessage: OutMessage.Cancelled(),
      };
    }
    case "Committed": {
      if (model.mode !== "edit") return { model };
      const error = policy.validate?.(model.draft);
      if (error)
        return {
          model: { ...model, error },
          commands: focus(model, message.returnFocus),
        };
      const next: Model = { ...model, mode: "view", error: "" };
      return {
        model: next,
        commands: focus(next, message.returnFocus),
        outMessage: OutMessage.Committed({ value: model.draft }),
      };
    }
  }
};

/** Controlled rendering can also adapt specialized editing engines (Tree rename). */
export const control = <Message>(
  config: Readonly<{
    id: string;
    value: string;
    label: string;
    multiline?: boolean;
    error?: string;
    status?: string;
    isDisabled?: boolean;
    isReadOnly?: boolean;
    isPending?: boolean;
    enter?: Policy["enter"];
    escape?: Policy["escape"];
    onChange: (value: string) => Message;
    onCommit: Message;
    onCancel: Message;
    onBlur?: Message;
  }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const blocked = config.isDisabled || config.isReadOnly || config.isPending;
  const isReadOnly = config.isReadOnly === true || config.isPending === true;

  const onKeyDown = ({ key, meta, ctrl }: Html.KeyPayload): Message | undefined => {
    if (blocked) return undefined;
    if (key === "Escape" && config.escape !== "keep") return config.onCancel;
    const policy = config.enter ?? (config.multiline ? "mod-enter" : "commit");
    return key === "Enter" && (policy === "commit" || (policy === "mod-enter" && (meta || ctrl)))
      ? config.onCommit
      : undefined;
  };

  let field: View.Content<Message>;
  if (config.multiline) {
    let textarea = h.textarea
      .onMount(GuardComposition())
      .id(config.id)
      .value(config.value)
      .attr("aria-label", config.label)
      .disabled(config.isDisabled === true)
      .attr("aria-busy", `${config.isPending === true}`)
      .attr("aria-invalid", `${Boolean(config.error)}`)
      .attr("aria-describedby", `${config.id}-status`)
      .attr("rows", "3")
      .pipe(applySx(styles.control))
      .on("input", ({ value }) => config.onChange(value))
      .on("keydown", onKeyDown, { preventDefault: true });
    if (isReadOnly) textarea = textarea.attr("readonly", "");
    if (config.onBlur !== undefined) textarea = textarea.on("blur", config.onBlur);
    field = textarea;
  } else {
    let input = h.input
      .onMount(GuardComposition())
      .id(config.id)
      .attr("type", "text")
      .value(config.value)
      .attr("aria-label", config.label)
      .disabled(config.isDisabled === true)
      .attr("aria-busy", `${config.isPending === true}`)
      .attr("aria-invalid", `${Boolean(config.error)}`)
      .attr("aria-describedby", `${config.id}-status`)
      .pipe(applySx(styles.control))
      .on("input", ({ value }) => config.onChange(value))
      .on("keydown", onKeyDown, { preventDefault: true });
    if (isReadOnly) input = input.attr("readonly", "");
    if (config.onBlur !== undefined) input = input.on("blur", config.onBlur);
    field = input;
  }

  return h.div.pipe(applySx(styles.column)).children(
    field,
    h.span
      .id(`${config.id}-status`)
      .attr("role", "status")
      .pipe(applySx(config.error ? styles.error : styles.muted))
      .children(
        config.error ||
          (config.isPending
            ? "Saving…"
            : (config.status ??
              (config.multiline
                ? "Ctrl/⌘+Enter to save · Escape to cancel"
                : "Enter to save · Escape to cancel"))),
      ),
  );
};

export const view = <ParentMessage>(
  config: Policy &
    Readonly<{
      model: Model;
      label: string;
      status?: string;
      toParentMessage: (message: Message) => ParentMessage;
    }>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const send = config.toParentMessage;
  return config.model.mode === "view"
    ? h.div.pipe(applySx(styles.column)).children(
        h.button
          .id(`${config.model.id}-view`)
          .attr("type", "button")
          .attr("aria-busy", `${config.isPending === true}`)
          .attr("aria-label", `Edit ${config.label}`)
          .disabled(
            config.isDisabled === true || config.isReadOnly === true || config.isPending === true,
          )
          .on("click", send(Message.Started()))
          .pipe(applySx(styles.button))
          .children(config.value || "Click to edit"),
        ...(config.isPending
          ? [h.span.attr("role", "status").pipe(applySx(styles.muted)).children("Saving…")]
          : []),
      )
    : control(
        {
          ...config,
          id: `${config.model.id}-edit`,
          value: config.model.draft,
          error: config.model.error,
          onChange: (value) => send(Message.Changed({ value })),
          onCommit: send(Message.Committed({ returnFocus: true })),
          onCancel: send(Message.Cancelled({ returnFocus: true })),
          onBlur: send(Message.Blurred()),
        },
        h,
      );
};
