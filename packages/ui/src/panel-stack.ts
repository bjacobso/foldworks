import { Effect, Queue, Schema as S, Stream } from "effect";
import { Command, Mount, UiSchema, type View } from "effect/ui";
import type { Html } from "effect/ui/html";
import * as Keyboard from "@foldworks/keyboard";
import { applySx } from "./sx";
import { desktopStyles as styles } from "./desktop.styles";

export const Panel = S.Struct({ id: S.String, returnFocusId: S.String });
export type Panel = typeof Panel.Type;
export const Model = S.Struct({ id: S.String, panels: S.Array(Panel) });
export type Model = typeof Model.Type;

export const Message = UiSchema.TaggedEnum({
  RequestedPush: { id: S.String, returnFocusId: S.String },
  RequestedPop: {},
  Focused: {},
});
export type Message = typeof Message.Type;

export const OutMessage = UiSchema.TaggedEnum({
  Push: { id: S.String, returnFocusId: S.String },
  Pop: {},
});
export type OutMessage = typeof OutMessage.Type;

export type UpdateResult = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message>>;
}>;

export type UpdateResultWithOutMessage = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message>>;
  outMessage?: OutMessage;
}>;

export const init = (id: string, rootId: string): Model => {
  if (!id || !rootId) throw new Error("PanelStack requires nonempty stack and root IDs.");
  return { id, panels: [{ id: rootId, returnFocusId: "" }] };
};

const Focus = Command.make(
  "FocusPanelStack",
  { args: { id: S.String, fallback: S.String } },
  ({ id, fallback }) =>
    Effect.sync(() => {
      if (typeof document === "undefined") return;
      const target = (id ? document.getElementById(id) : null) ?? document.getElementById(fallback);
      if (target instanceof HTMLElement) {
        target.focus();
      }
    }).pipe(Effect.as(Message.Focused())),
);

/** Requests do not change history. The host accepts them with push/pop after permission checks. */
export const update = (model: Model, message: Message): UpdateResultWithOutMessage => ({
  model,
  ...(message._tag === "RequestedPush"
    ? {
        outMessage: OutMessage.Push({
          id: message.id,
          returnFocusId: message.returnFocusId,
        }),
      }
    : message._tag === "RequestedPop" && model.panels.length > 1
      ? { outMessage: OutMessage.Pop() }
      : {}),
});

export const push = (model: Model, panel: Panel): UpdateResult => {
  if (!panel.id || model.panels.some((item) => item.id === panel.id))
    throw new Error("Panel IDs must be nonempty and unique in the stack.");
  return {
    model: { ...model, panels: [...model.panels, panel] },
    commands: [Focus.make({ id: `${model.id}-heading`, fallback: `${model.id}-heading` })],
  };
};

export const pop = (model: Model): UpdateResult =>
  model.panels.length <= 1
    ? { model }
    : {
        model: { ...model, panels: model.panels.slice(0, -1) },
        commands: [
          Focus.make({
            id: model.panels.at(-1)!.returnFocusId,
            fallback: `${model.id}-heading`,
          }),
        ],
      };

const BackKey = Mount.makeStream("PanelStackBackKey", {}, (element: HTMLElement) =>
  Stream.callback<Message>((queue) =>
    Effect.gen(function* () {
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          const key = (event: Event) => {
            const keyboard = event as KeyboardEvent;
            const editable = event
              .composedPath()
              .some(
                (node) =>
                  node instanceof HTMLElement &&
                  (node.matches("input,textarea,select") || node.isContentEditable),
              );
            if (
              element.getAttribute("data-can-pop") !== "true" ||
              !Keyboard.resolve(
                [
                  {
                    id: "back",
                    label: "Back",
                    shortcut: Keyboard.shortcut("ArrowLeft", "Alt"),
                  },
                ],
                keyboard,
                "other",
                [],
                editable,
              )
            )
              return;
            keyboard.preventDefault();
            keyboard.stopPropagation();
            Queue.offerUnsafe(queue, Message.RequestedPop());
          };
          element.addEventListener("keydown", key);
          return () => element.removeEventListener("keydown", key);
        }),
        (dispose) => Effect.sync(dispose),
      );
      return yield* Effect.never;
    }),
  ),
);

export const view = <ParentMessage>(
  h: Html.H<ParentMessage>,
  config: Readonly<{
    model: Model;
    title: (id: string) => string;
    render: (id: string) => View.Input<ParentMessage>;
    toParentMessage: (message: Message) => ParentMessage;
  }>,
): View.Content<ParentMessage> => {
  const active = config.model.panels.at(-1);
  if (!active) throw new Error("PanelStack requires a root panel.");
  return h.section
    .attr("aria-labelledby", `${config.model.id}-heading`)
    .attr("data-can-pop", String(config.model.panels.length > 1))
    .pipe(applySx(styles.column, styles.surface))
    .onMount(Mount.map(BackKey(), config.toParentMessage))
    .children(
      h.header
        .pipe(applySx(styles.row))
        .children(
          ...(config.model.panels.length > 1
            ? [
                h.button
                  .attr("type", "button")
                  .on("click", config.toParentMessage(Message.RequestedPop()))
                  .attr("aria-label", "Back to previous panel")
                  .pipe(applySx(styles.button))
                  .children("← Back"),
              ]
            : []),
          h.h3
            .id(`${config.model.id}-heading`)
            .attr("tabindex", "-1")
            .children(config.title(active.id)),
        ),
      h.div
        .key(active.id)
        .attr("data-panel-id", active.id)
        .pipe(applySx(styles.panel))
        .children(config.render(active.id)),
    );
};
