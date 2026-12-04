import { Option, Schema as S, Stream } from "effect";
import { Subscription, UiSchema, type View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { moveNode, type NodeLocation, type QueryGroup } from "./query";

export const DEFAULT_ACTIVATION_THRESHOLD = 8;
export const RULE_ITEM_PREFIX = "query-rule:";
export const GROUP_ITEM_PREFIX = "query-group:";
export const RULE_TARGET_PREFIX = "query-target:";

const Orientation = S.Literals(["Vertical", "Horizontal"]);
export type Orientation = typeof Orientation.Type;

export const DropTarget = S.Struct({
  containerId: S.String,
  index: S.Number,
});
export type DropTarget = typeof DropTarget.Type;

const DragState = UiSchema.TaggedEnum({
  Idle: {},
  Pending: {
    itemId: S.String,
    sourceContainerId: S.String,
    sourceIndex: S.Number,
    originX: S.Number,
    originY: S.Number,
  },
  Dragging: {
    itemId: S.String,
    sourceContainerId: S.String,
    sourceIndex: S.Number,
    originX: S.Number,
    originY: S.Number,
    currentX: S.Number,
    currentY: S.Number,
    maybeDropTarget: S.Option(DropTarget),
  },
  KeyboardDragging: {
    itemId: S.String,
    sourceContainerId: S.String,
    sourceIndex: S.Number,
    targetContainerId: S.String,
    targetIndex: S.Number,
  },
});
export type DragState = typeof DragState.Type;

export const Model = S.Struct({
  id: S.String,
  orientation: Orientation,
  activationThreshold: S.Number,
  dragState: DragState,
});
export type Model = typeof Model.Type;

export const Message = UiSchema.TaggedEnum({
  PressedDraggable: {
    itemId: S.String,
    containerId: S.String,
    index: S.Number,
    clientX: S.Number,
    clientY: S.Number,
  },
  MovedPointer: {
    clientX: S.Number,
    clientY: S.Number,
    maybeDropTarget: S.Option(DropTarget),
  },
  ReleasedPointer: {},
  CancelledDrag: {},
  ActivatedKeyboardDrag: {
    itemId: S.String,
    containerId: S.String,
    index: S.Number,
  },
  MovedKeyboardTarget: {
    containerId: S.String,
    index: S.Number,
  },
  ConfirmedKeyboardDrag: {},
});
export type Message = typeof Message.Type;

export const OutMessage = UiSchema.TaggedEnum({
  Reordered: {
    itemId: S.String,
    fromContainerId: S.String,
    fromIndex: S.Number,
    toContainerId: S.String,
    toIndex: S.Number,
  },
  Cancelled: {},
});
export type OutMessage = typeof OutMessage.Type;

export type InitConfig = Readonly<{
  id: string;
  orientation?: Orientation;
  activationThreshold?: number;
}>;

export const init = (config: InitConfig): Model => ({
  id: config.id,
  orientation: config.orientation ?? "Vertical",
  activationThreshold: config.activationThreshold ?? DEFAULT_ACTIVATION_THRESHOLD,
  dragState: DragState.Idle(),
});

export type UpdateReturn = Readonly<{
  model: Model;
  outMessage?: OutMessage;
}>;

const idle = (model: Model): Model => ({ ...model, dragState: DragState.Idle() });

export const update = (model: Model, message: Message): UpdateReturn =>
  Message.match(message, {
    PressedDraggable: ({ itemId, containerId, index, clientX, clientY }) => {
      if (model.dragState._tag !== "Idle") return { model };
      return {
        model: {
          ...model,
          dragState: DragState.Pending({
            itemId,
            sourceContainerId: containerId,
            sourceIndex: index,
            originX: clientX,
            originY: clientY,
          }),
        },
      };
    },
    MovedPointer: ({ clientX, clientY, maybeDropTarget }) => {
      const state = model.dragState;
      switch (state._tag) {
        case "Pending": {
          const distance = Math.hypot(clientX - state.originX, clientY - state.originY);
          if (distance < model.activationThreshold) return { model };
          return {
            model: {
              ...model,
              dragState: DragState.Dragging({
                itemId: state.itemId,
                sourceContainerId: state.sourceContainerId,
                sourceIndex: state.sourceIndex,
                originX: state.originX,
                originY: state.originY,
                currentX: clientX,
                currentY: clientY,
                maybeDropTarget,
              }),
            },
          };
        }
        case "Dragging":
          return {
            model: {
              ...model,
              dragState: {
                ...state,
                currentX: clientX,
                currentY: clientY,
                maybeDropTarget,
              },
            },
          };
        default:
          return { model };
      }
    },
    ReleasedPointer: () => {
      const state = model.dragState;
      if (state._tag === "Dragging" && Option.isSome(state.maybeDropTarget)) {
        const target = state.maybeDropTarget.value;
        return {
          model: idle(model),
          outMessage: OutMessage.Reordered({
            itemId: state.itemId,
            fromContainerId: state.sourceContainerId,
            fromIndex: state.sourceIndex,
            toContainerId: target.containerId,
            toIndex: target.index,
          }),
        };
      }
      return { model: idle(model) };
    },
    CancelledDrag: () => {
      const wasActive =
        model.dragState._tag === "Dragging" || model.dragState._tag === "KeyboardDragging";
      return wasActive
        ? { model: idle(model), outMessage: OutMessage.Cancelled() }
        : { model: idle(model) };
    },
    ActivatedKeyboardDrag: ({ itemId, containerId, index }) => ({
      model: {
        ...model,
        dragState: DragState.KeyboardDragging({
          itemId,
          sourceContainerId: containerId,
          sourceIndex: index,
          targetContainerId: containerId,
          targetIndex: index,
        }),
      },
    }),
    MovedKeyboardTarget: ({ containerId, index }) =>
      model.dragState._tag === "KeyboardDragging"
        ? {
            model: {
              ...model,
              dragState: {
                ...model.dragState,
                targetContainerId: containerId,
                targetIndex: index,
              },
            },
          }
        : { model },
    ConfirmedKeyboardDrag: () => {
      const state = model.dragState;
      if (state._tag !== "KeyboardDragging") return { model };
      return {
        model: idle(model),
        outMessage: OutMessage.Reordered({
          itemId: state.itemId,
          fromContainerId: state.sourceContainerId,
          fromIndex: state.sourceIndex,
          toContainerId: state.targetContainerId,
          toIndex: state.targetIndex,
        }),
      };
    },
  });

export const isDragging = (model: Model): boolean =>
  model.dragState._tag === "Dragging" || model.dragState._tag === "KeyboardDragging";

export const maybeDraggedItemId = (model: Model): Option.Option<string> =>
  model.dragState._tag === "Dragging" || model.dragState._tag === "KeyboardDragging"
    ? Option.some(model.dragState.itemId)
    : Option.none();

export const maybeDropTarget = (model: Model): Option.Option<DropTarget> => {
  switch (model.dragState._tag) {
    case "Dragging":
      return model.dragState.maybeDropTarget;
    case "KeyboardDragging":
      return Option.some({
        containerId: model.dragState.targetContainerId,
        index: model.dragState.targetIndex,
      });
    default:
      return Option.none();
  }
};

export const ghostStyle = (model: Model): Option.Option<Readonly<Record<string, string>>> =>
  model.dragState._tag === "Dragging"
    ? Option.some({
        position: "fixed",
        left: "0px",
        top: "0px",
        transform: `translate3d(${model.dragState.currentX}px, ${model.dragState.currentY}px, 0)`,
        "pointer-events": "none",
        "z-index": "9999",
      })
    : Option.none();

export type InteractiveBuilder<ParentMessage> = View.ElementBuilder<
  ParentMessage,
  any,
  any,
  any,
  any
> & {
  attr(name: any, value: any): any;
  on(event: any, handler: any, options?: any): any;
};

const appendInlineStyle = <B extends InteractiveBuilder<any>>(
  builder: B,
  declaration: string,
): B => {
  const existing = builder.elementAttrs["style"];
  const next = existing ? `${existing};${declaration}` : declaration;
  return builder.attr("style", next) as B;
};

export type DraggableConfig<ParentMessage> = Readonly<{
  model: Model;
  itemId: string;
  containerId: string;
  index: number;
  toParentMessage: (message: Message) => ParentMessage;
}>;

export const draggable =
  <ParentMessage>(config: DraggableConfig<ParentMessage>) =>
  <B extends InteractiveBuilder<ParentMessage>>(builder: B): B => {
    const dragging = Option.getOrUndefined(maybeDraggedItemId(config.model)) === config.itemId;
    const out = appendInlineStyle(
      builder
        .attr("tabindex", "0")
        .attr("data-dnd-item", config.itemId)
        .attr("data-dnd-container", config.containerId)
        .attr("data-dnd-index", String(config.index))
        .attr("data-dragging", dragging ? "true" : "false"),
      "touch-action:none",
    );
    return out.on("pointerdown", (event: Html.PointerPayload) =>
      event.button === 0
        ? config.toParentMessage(
            Message.PressedDraggable({
              itemId: config.itemId,
              containerId: config.containerId,
              index: config.index,
              clientX: event.x,
              clientY: event.y,
            }),
          )
        : undefined,
    ) as B;
  };

export const droppable =
  (containerId: string, label?: string) =>
  <B extends InteractiveBuilder<any>>(builder: B): B => {
    let out = builder.attr("data-dnd-droppable", containerId);
    if (label !== undefined) {
      out = out.attr("aria-label", label);
    }
    return out as B;
  };

const dropTargetAtPoint = (clientX: number, clientY: number): Option.Option<DropTarget> => {
  if (typeof document === "undefined" || typeof document.elementsFromPoint !== "function") {
    return Option.none();
  }
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const element of elements) {
    const containerId = element.getAttribute("data-dnd-droppable");
    if (containerId !== null) {
      const indexAttr = element.getAttribute("data-dnd-index");
      const index = indexAttr !== null ? Number.parseInt(indexAttr, 10) : 0;
      return Option.some({
        containerId,
        index: Number.isNaN(index) ? 0 : index,
      });
    }
  }
  return Option.none();
};

export const dragSubscriptions = <ParentMessage = Message>(
  model: Model,
  toParentMessage: (message: Message) => ParentMessage = (message) =>
    message as unknown as ParentMessage,
): ReadonlyArray<Subscription.Subscription<ParentMessage>> => {
  if (model.dragState._tag === "Idle") return [];
  return [
    Subscription.make(`query-builder-dnd:${model.id}:pointer`, true, () =>
      Stream.suspend(() => {
        if (typeof document === "undefined") return Stream.empty;
        return Stream.mergeAll(
          [
            Stream.fromEventListener<PointerEvent>(document, "pointermove").pipe(
              Stream.map((event) =>
                toParentMessage(
                  Message.MovedPointer({
                    clientX: event.clientX,
                    clientY: event.clientY,
                    maybeDropTarget: dropTargetAtPoint(event.clientX, event.clientY),
                  }),
                ),
              ),
            ),
            Stream.fromEventListener<PointerEvent>(document, "pointerup").pipe(
              Stream.map(() => toParentMessage(Message.ReleasedPointer())),
            ),
            Stream.fromEventListener<PointerEvent>(document, "pointercancel").pipe(
              Stream.map(() => toParentMessage(Message.CancelledDrag())),
            ),
          ],
          { concurrency: "unbounded" },
        );
      }),
    ),
    Subscription.make(`query-builder-dnd:${model.id}:escape`, true, () =>
      Stream.suspend(() => {
        if (typeof document === "undefined") return Stream.empty;
        return Stream.fromEventListener<KeyboardEvent>(document, "keydown").pipe(
          Stream.filter((event) => event.key === "Escape"),
          Stream.map(() => toParentMessage(Message.CancelledDrag())),
        );
      }),
    ),
  ];
};

const decodeSegment = (value: string): string | undefined => {
  try {
    const decoded = decodeURIComponent(value);
    return decoded.length > 0 ? decoded : undefined;
  } catch {
    return undefined;
  }
};

export const ruleItemId = (ruleId: string): string =>
  `${RULE_ITEM_PREFIX}${encodeURIComponent(ruleId)}`;

export const ruleIdFromItemId = (itemId: string): string | undefined =>
  itemId.startsWith(RULE_ITEM_PREFIX)
    ? decodeSegment(itemId.slice(RULE_ITEM_PREFIX.length))
    : undefined;

export const groupItemId = (groupId: string): string =>
  `${GROUP_ITEM_PREFIX}${encodeURIComponent(groupId)}`;

export const groupIdFromItemId = (itemId: string): string | undefined =>
  itemId.startsWith(GROUP_ITEM_PREFIX)
    ? decodeSegment(itemId.slice(GROUP_ITEM_PREFIX.length))
    : undefined;

/** Resolves a rule or group drag item back to its query node id. */
export const nodeIdFromItemId = (itemId: string): string | undefined =>
  ruleIdFromItemId(itemId) ?? groupIdFromItemId(itemId);

export const ruleTargetId = (location: NodeLocation): string =>
  `${RULE_TARGET_PREFIX}${encodeURIComponent(location.groupId)}:${String(location.index)}`;

export const ruleLocationFromTargetId = (targetId: string): NodeLocation | undefined => {
  if (!targetId.startsWith(RULE_TARGET_PREFIX)) return undefined;
  const encoded = targetId.slice(RULE_TARGET_PREFIX.length);
  const separator = encoded.lastIndexOf(":");
  if (separator <= 0) return undefined;
  const groupId = decodeSegment(encoded.slice(0, separator));
  const rawIndex = encoded.slice(separator + 1);
  if (groupId === undefined || !/^\d+$/.test(rawIndex)) return undefined;
  const index = Number(rawIndex);
  return Number.isSafeInteger(index) ? { groupId, index } : undefined;
};

export type ApplyNodeReorderConfig = Readonly<{
  query: QueryGroup;
  reordered: Extract<OutMessage, { readonly _tag: "Reordered" }>;
}>;

/** @deprecated Use ApplyNodeReorderConfig. */
export type ApplyRuleReorderConfig = ApplyNodeReorderConfig;

/** Commits a completed rule or group drag, or returns `undefined` for invalid drops. */
export const applyNodeReorder = (config: ApplyNodeReorderConfig): QueryGroup | undefined => {
  const nodeId = nodeIdFromItemId(config.reordered.itemId);
  const location = ruleLocationFromTargetId(config.reordered.toContainerId);
  return nodeId === undefined || location === undefined
    ? undefined
    : moveNode(config.query, nodeId, location);
};

/** @deprecated Use applyNodeReorder, which also moves groups. */
export const applyRuleReorder = applyNodeReorder;
