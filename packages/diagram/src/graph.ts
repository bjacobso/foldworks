import { Effect, Option, Schema as S } from "effect";
import { Command, type Subscription, UiSchema, type View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  ancestorIds,
  childrenOf,
  type DiagramDocument,
  type DiagramNode,
  type NoteData,
} from "./document";
import * as Diagram from "./interaction";
import { createLayeredLayout, type LayeredDirection } from "./layout";

export type GraphTone = "neutral" | "info" | "success" | "warning" | "danger" | "muted";
export type GraphNodeData = Readonly<{ label: string; description?: string; tone?: GraphTone }>;
export type GraphEdgeData = Readonly<{ label?: string; tone?: GraphTone }>;
export type GraphDocument = DiagramDocument<GraphNodeData, GraphEdgeData>;

export const Model = S.Struct({
  canvas: Diagram.Model,
  collapsedIds: S.Array(S.String),
  focusId: S.Option(S.String),
  hops: S.Number,
  direction: S.Literals(["Down", "Right"]),
});
export type Model = typeof Model.Type;

export const Message = UiSchema.TaggedEnum({
  GotCanvasMessage: { message: Diagram.Message },
  SelectedNode: { id: S.String },
  ActivatedNode: { id: S.String },
  ToggledNode: { id: S.String },
  ChangedNeighborhood: { id: S.Option(S.String), hops: S.Number },
  RequestedFit: {},
  MeasuredCanvas: { width: S.Number, height: S.Number, focusId: S.Option(S.String) },
  RequestedFocus: { id: S.String },
  CompletedFocus: {},
});
export type Message = typeof Message.Type;

export const OutMessage = UiSchema.TaggedEnum({
  Selected: { id: S.String },
  ClearedSelection: {},
  Activated: { id: S.String },
  ChangedExpansion: { id: S.String, isExpanded: S.Boolean },
});
export type OutMessage = typeof OutMessage.Type;

export const init = (
  config: Readonly<{
    id: string;
    collapsedIds?: readonly string[];
    focusId?: string;
    hops?: number;
    direction?: LayeredDirection;
  }>,
): Model => ({
  canvas: Diagram.init({ id: config.id }),
  collapsedIds: config.collapsedIds ?? [],
  focusId: Option.fromUndefinedOr(config.focusId),
  hops: Number.isFinite(config.hops) ? Math.max(0, Math.floor(config.hops!)) : 1,
  direction: config.direction ?? "Down",
});

/** Undirected N-hop exploration, preserving document order and handling cycles. */
export const neighborhoodIds = (
  document: GraphDocument,
  id: string,
  hops: number,
): ReadonlySet<string> => {
  const ids = new Set<string>();
  if (!document.nodes.some((node) => node.id === id)) return ids;
  ids.add(id);
  const neighbors = new Map<string, string[]>();
  for (const edge of document.edges) {
    neighbors.set(edge.source.nodeId, [
      ...(neighbors.get(edge.source.nodeId) ?? []),
      edge.target.nodeId,
    ]);
    neighbors.set(edge.target.nodeId, [
      ...(neighbors.get(edge.target.nodeId) ?? []),
      edge.source.nodeId,
    ]);
  }
  let frontier = [id];
  const limit = Number.isFinite(hops)
    ? Math.min(document.nodes.length, Math.max(0, Math.floor(hops)))
    : 0;
  const known = new Set(document.nodes.map((node) => node.id));
  for (let depth = 0; depth < limit; depth++) {
    const next: string[] = [];
    for (const node of frontier)
      for (const neighbor of neighbors.get(node) ?? []) {
        if (ids.has(neighbor) || !known.has(neighbor)) continue;
        ids.add(neighbor);
        next.push(neighbor);
      }
    frontier = next;
    if (frontier.length === 0) break;
  }
  return ids;
};

/** Hide collapsed descendants and reroute external edges to the collapsed parent. */
export const visibleDocument = (model: Model, document: GraphDocument): GraphDocument => {
  const focus = Option.getOrUndefined(model.focusId);
  const neighborhood =
    focus === undefined ? undefined : new Set(neighborhoodIds(document, focus, model.hops));
  if (neighborhood !== undefined)
    for (const id of [...neighborhood])
      for (const ancestor of ancestorIds(document.nodes, id)) neighborhood.add(ancestor);
  const nodes = document.nodes.filter(
    (node) =>
      (neighborhood === undefined || neighborhood.has(node.id)) &&
      !ancestorIds(document.nodes, node.id).some((id) => model.collapsedIds.includes(id)),
  );
  const shown = new Set(nodes.map((node) => node.id));
  const endpoint = (id: string) =>
    shown.has(id) ? id : ancestorIds(document.nodes, id).find((ancestor) => shown.has(ancestor));
  const edges = document.edges.flatMap((edge) => {
    // Neighborhood filtering must not invent edges from nodes outside the neighborhood.
    if (
      neighborhood !== undefined &&
      (!neighborhood.has(edge.source.nodeId) || !neighborhood.has(edge.target.nodeId))
    )
      return [];
    const source = endpoint(edge.source.nodeId);
    const target = endpoint(edge.target.nodeId);
    if (
      source === undefined ||
      target === undefined ||
      (source === target && edge.source.nodeId !== edge.target.nodeId)
    )
      return [];
    return [
      {
        ...edge,
        source: source === edge.source.nodeId ? edge.source : { nodeId: source },
        target: target === edge.target.nodeId ? edge.target : { nodeId: target },
      },
    ];
  });
  return { nodes, edges, annotations: [] };
};

export const layout = (document: GraphDocument, direction: LayeredDirection = "Down") =>
  createLayeredLayout<GraphNodeData, GraphEdgeData, NoteData>({
    nodeSize: (node) => node.size ?? { width: 180, height: 64 },
    direction,
    edgeRouting: "Orthogonal",
    containerPadding: { top: 76, right: 24, bottom: 24, left: 24 },
  })(document);

/** Up/down follow incoming/outgoing edges; left/right walk siblings in source order. */
export const navigationTarget = (
  document: GraphDocument,
  id: string,
  key: string,
  direction: LayeredDirection = "Down",
): string | undefined => {
  const node = document.nodes.find((node) => node.id === id);
  if (node === undefined) return undefined;
  const previous = direction === "Down" ? "ArrowUp" : "ArrowLeft";
  const next = direction === "Down" ? "ArrowDown" : "ArrowRight";
  if (key === previous || key === next) {
    const edge = document.edges.find((edge) =>
      key === next
        ? edge.source.nodeId === id && edge.target.nodeId !== id
        : edge.target.nodeId === id && edge.source.nodeId !== id,
    );
    return key === next ? edge?.target.nodeId : edge?.source.nodeId;
  }
  const siblings = childrenOf(document.nodes, node.parentId);
  const at = siblings.findIndex((sibling) => sibling.id === id);
  const offset =
    key === (direction === "Down" ? "ArrowLeft" : "ArrowUp")
      ? -1
      : key === (direction === "Down" ? "ArrowRight" : "ArrowDown")
        ? 1
        : 0;
  return offset === 0 ? undefined : siblings[at + offset]?.id;
};

const MeasureCanvas = Command.make(
  "MeasureGraphCanvas",
  { args: { id: S.String, focusId: S.Option(S.String) } },
  ({ id, focusId }) =>
    Effect.sync(() => {
      const canvas =
        typeof document === "undefined"
          ? null
          : document.getElementById(id)?.querySelector<HTMLElement>("[data-graph-canvas]");
      return Message.MeasuredCanvas({
        width: canvas?.clientWidth ?? 800,
        height: canvas?.clientHeight ?? 500,
        focusId,
      });
    }),
);

const FocusNode = Command.make(
  "FocusGraphNode",
  { args: { id: S.String, nodeId: S.String } },
  ({ id, nodeId }) =>
    Effect.promise(
      () =>
        new Promise<Message>((resolve) =>
          requestAnimationFrame(() => {
            if (typeof document !== "undefined") {
              document
                .getElementById(id)
                ?.querySelector<HTMLElement>(`[data-graph-node="${CSS.escape(nodeId)}"]`)
                ?.focus({ preventScroll: true });
            }
            resolve(Message.CompletedFocus());
          }),
        ),
    ),
);

export type UpdateReturn = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message>>;
  outMessage?: OutMessage;
}>;

const select = (model: Model, id: string): UpdateReturn => ({
  model: { ...model, canvas: Diagram.select(model.canvas, [id]) },
  outMessage: OutMessage.Selected({ id }),
});

/** The host supplies its document; graph interaction never edits it. */
export const update = (model: Model, message: Message, document: GraphDocument): UpdateReturn =>
  Message.match(message, {
    GotCanvasMessage: ({ message }): UpdateReturn => {
      const result = Diagram.update(model.canvas, message);
      return {
        model: { ...model, canvas: result.model },
        ...(result.outMessage?._tag === "ChangedSelection" && result.outMessage.ids.length === 0
          ? { outMessage: OutMessage.ClearedSelection() }
          : {}),
      };
    },
    SelectedNode: ({ id }): UpdateReturn =>
      document.nodes.some((node) => node.id === id) ? select(model, id) : { model },
    ActivatedNode: ({ id }): UpdateReturn =>
      document.nodes.some((node) => node.id === id)
        ? {
            model: { ...model, canvas: Diagram.select(model.canvas, [id]) },
            outMessage: OutMessage.Activated({ id }),
          }
        : { model },
    ToggledNode: ({ id }): UpdateReturn => {
      if (!document.nodes.some((node) => node.id === id)) return { model };
      const isExpanded = model.collapsedIds.includes(id);
      const next = {
        ...model,
        collapsedIds: isExpanded
          ? model.collapsedIds.filter((key) => key !== id)
          : [...model.collapsedIds, id],
      };
      const selected = model.canvas.selection[0];
      if (selected !== undefined && ancestorIds(document.nodes, selected).includes(id))
        next.canvas = Diagram.select(model.canvas, [id]);
      return { model: next, outMessage: OutMessage.ChangedExpansion({ id, isExpanded }) };
    },
    ChangedNeighborhood: ({ id, hops }): UpdateReturn => ({
      model: {
        ...model,
        focusId: id,
        hops: Number.isFinite(hops) ? Math.max(0, Math.floor(hops)) : 1,
      },
    }),
    RequestedFit: (): UpdateReturn => ({
      model,
      commands: [MeasureCanvas.make({ id: model.canvas.id, focusId: Option.none() })],
    }),
    RequestedFocus: ({ id }): UpdateReturn => {
      if (!document.nodes.some((node) => node.id === id)) return { model };
      const ancestors = ancestorIds(document.nodes, id);
      const next = {
        ...model,
        collapsedIds: model.collapsedIds.filter((key) => !ancestors.includes(key)),
        focusId: Option.isSome(model.focusId) ? Option.some(id) : model.focusId,
        canvas: Diagram.select(model.canvas, [id]),
      };
      return {
        model: next,
        commands: [
          MeasureCanvas.make({ id: model.canvas.id, focusId: Option.some(id) }),
          FocusNode.make({ id: model.canvas.id, nodeId: id }),
        ],
      };
    },
    MeasuredCanvas: ({ width, height, focusId }): UpdateReturn => {
      const scene = layout(visibleDocument(model, document), model.direction);
      const focused = Option.isSome(focusId) ? scene.nodes.get(focusId.value) : undefined;
      const bounds = focused ?? scene.bounds;
      return {
        model: {
          ...model,
          canvas: { ...model.canvas, viewport: Diagram.fitViewport(bounds, { width, height }) },
        },
      };
    },
    CompletedFocus: (): UpdateReturn => ({ model }),
  });

export const subscriptions = <ParentMessage = Message>(
  model: Model,
  toParentMessage: (message: Message) => ParentMessage = (message) =>
    message as unknown as ParentMessage,
): ReadonlyArray<Subscription.Subscription<ParentMessage>> =>
  Diagram.subscriptions(model.canvas, (message) =>
    toParentMessage(Message.GotCanvasMessage({ message })),
  );

export type ViewConfig<ParentMessage> = Readonly<{
  model: Model;
  document: GraphDocument;
  toParentMessage: (message: Message) => ParentMessage;
  label?: string;
  height?: number;
  showList?: boolean;
}>;

export const view = <ParentMessage>(
  config: ViewConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const { model, toParentMessage: send } = config;
  const document = visibleDocument(model, config.document);
  const scene = layout(document, model.direction);
  const edgeById = new Map(document.edges.map((edge) => [edge.id, edge]));
  const nodeById = new Map(document.nodes.map((node) => [node.id, node]));
  const candidate = model.canvas.selection[0];
  const selected = document.nodes.some((node) => node.id === candidate)
    ? candidate
    : document.nodes[0]?.id;

  const focusDomSelector = (selector: string) => {
    if (typeof globalThis.document === "undefined") return;
    const element = globalThis.document.querySelector(selector);
    if (typeof HTMLElement !== "undefined" && element instanceof HTMLElement) {
      element.focus();
    }
  };

  const nodeButton = (node: DiagramNode<GraphNodeData>, isList = false) =>
    h.button
      .attr("type", "button")
      .attr(isList ? "data-graph-list-node" : "data-graph-node", node.id)
      .attr(
        isList ? "data-graph-list-dom-id" : "data-graph-dom-id",
        `${encodeURIComponent(model.canvas.id)}:${encodeURIComponent(node.id)}`,
      )
      .attr("data-tone", node.data.tone ?? "neutral")
      .attr("aria-pressed", model.canvas.selection.includes(node.id) ? "true" : "false")
      .attr(
        "aria-label",
        node.data.description === undefined
          ? node.data.label
          : `${node.data.label}: ${node.data.description}`,
      )
      .on("click", send(Message.SelectedNode({ id: node.id })))
      .on("dblclick", send(Message.ActivatedNode({ id: node.id })))
      .on(
        "keydown",
        (event: Html.KeyPayload) => {
          if (event.key === "Enter") {
            focusDomSelector(
              `[data-${isList ? "graph-list-dom-id" : "graph-dom-id"}="${encodeURIComponent(model.canvas.id)}:${encodeURIComponent(node.id)}"]`,
            );
            return send(Message.ActivatedNode({ id: node.id }));
          }
          const target = navigationTarget(document, node.id, event.key, model.direction);
          if (target === undefined) return undefined;
          focusDomSelector(
            `[data-${isList ? "graph-list-dom-id" : "graph-dom-id"}="${encodeURIComponent(model.canvas.id)}:${encodeURIComponent(target)}"]`,
          );
          return send(Message.SelectedNode({ id: target }));
        },
        { preventDefault: true },
      );

  const canvasSend = (message: Diagram.Message) => send(Message.GotCanvasMessage({ message }));

  return h.section
    .id(model.canvas.id)
    .class("fw-graph")
    .attr("aria-label", config.label ?? "Graph")
    .children(
      h.div
        .class("fw-graph__toolbar")
        .attr("role", "toolbar")
        .attr("aria-label", "Graph controls")
        .children(
          h.button
            .attr("type", "button")
            .on("click", send(Message.RequestedFit()))
            .children("Fit graph"),
          h.button
            .attr("type", "button")
            .on("click", canvasSend(Diagram.Message.ClickedZoomOut()))
            .children("Zoom out"),
          h.button
            .attr("type", "button")
            .on("click", canvasSend(Diagram.Message.ClickedZoomIn()))
            .children("Zoom in"),
          ...(Option.isNone(model.focusId)
            ? []
            : [
                h.button
                  .attr("type", "button")
                  .on(
                    "click",
                    send(Message.ChangedNeighborhood({ id: model.focusId, hops: model.hops + 1 })),
                  )
                  .children("Expand neighborhood"),
                h.button
                  .attr("type", "button")
                  .disabled(model.hops <= 0)
                  .on(
                    "click",
                    send(
                      Message.ChangedNeighborhood({
                        id: model.focusId,
                        hops: Math.max(0, model.hops - 1),
                      }),
                    ),
                  )
                  .children("Collapse neighborhood"),
                h.button
                  .attr("type", "button")
                  .on(
                    "click",
                    send(Message.ChangedNeighborhood({ id: Option.none(), hops: model.hops })),
                  )
                  .children("Show all"),
              ]),
        ),
      h.div
        .class("fw-graph__canvas")
        .attr("data-graph-canvas", "true")
        .style({ height: `${config.height ?? 500}px` })
        .children(
          h.div
            .pipe(Diagram.canvasAttributes({ model: model.canvas, toParentMessage: canvasSend }))
            .class("fw-graph__background"),
          h.div
            .class("fw-graph__world")
            .style({ transform: Diagram.worldTransform(model.canvas) })
            .children(
              h.svg
                .class("fw-graph__edges")
                .attr("aria-hidden", "true")
                .attr("width", String(Math.max(1, scene.bounds.x + scene.bounds.width)))
                .attr("height", String(Math.max(1, scene.bounds.y + scene.bounds.height)))
                .children(
                  ...scene.edges.flatMap((edge) => {
                    const data = edgeById.get(edge.id)?.data;
                    const points = edge.points;
                    const last = points.at(-1);
                    const previous = points.at(-2);
                    const arrow =
                      last === undefined || previous === undefined
                        ? []
                        : (() => {
                            const angle = Math.atan2(last.y - previous.y, last.x - previous.x);
                            const back = {
                              x: last.x - 9 * Math.cos(angle),
                              y: last.y - 9 * Math.sin(angle),
                            };
                            return [
                              h.polyline.attr(
                                "points",
                                `${back.x + 4 * Math.sin(angle)},${back.y - 4 * Math.cos(angle)} ${last.x},${last.y} ${back.x - 4 * Math.sin(angle)},${back.y + 4 * Math.cos(angle)}`,
                              ),
                            ];
                          })();
                    return [
                      h.g
                        .attr("data-tone", data?.tone ?? "neutral")
                        .children(
                          h.polyline.attr(
                            "points",
                            points.map((point) => `${point.x},${point.y}`).join(" "),
                          ),
                          ...arrow,
                        ),
                    ];
                  }),
                ),
              ...[...scene.nodes.values()].map((position) => {
                const node = nodeById.get(position.id)!;
                const hasChildren = config.document.nodes.some(
                  (child) => child.parentId === node.id,
                );
                return h.div
                  .key(node.id)
                  .class("fw-graph__node")
                  .attr("data-container", position.isContainer ? "true" : "false")
                  .attr("data-tone", node.data.tone ?? "neutral")
                  .style({
                    left: `${position.x}px`,
                    top: `${position.y}px`,
                    width: `${position.width}px`,
                    height: `${position.height}px`,
                  })
                  .children(
                    nodeButton(node)
                      .class("fw-graph__node-label")
                      .attr("tabindex", node.id === selected ? "0" : "-1")
                      .children(node.data.label),
                    ...(hasChildren
                      ? [
                          h.button
                            .attr("type", "button")
                            .class("fw-graph__disclosure")
                            .attr(
                              "aria-label",
                              `${model.collapsedIds.includes(node.id) ? "Expand" : "Collapse"} ${node.data.label}`,
                            )
                            .attr(
                              "aria-expanded",
                              model.collapsedIds.includes(node.id) ? "false" : "true",
                            )
                            .on("click", send(Message.ToggledNode({ id: node.id })))
                            .children(model.collapsedIds.includes(node.id) ? "+" : "−"),
                        ]
                      : []),
                  );
              }),
              // Labels paint above node headers; compound edges can pass through them.
              h.svg
                .class("fw-graph__edges")
                .attr("aria-hidden", "true")
                .attr("width", String(Math.max(1, scene.bounds.x + scene.bounds.width)))
                .attr("height", String(Math.max(1, scene.bounds.y + scene.bounds.height)))
                .children(
                  ...scene.edges.flatMap((edge) => {
                    const data = edgeById.get(edge.id)?.data;
                    return data?.label === undefined || edge.labelPosition === undefined
                      ? []
                      : [
                          h.g.attr("data-tone", data.tone ?? "neutral").children(
                            h.svgText
                              .attr("x", String(edge.labelPosition.x))
                              .attr("y", String(edge.labelPosition.y - 6))
                              .attr("text-anchor", "middle")
                              .children(data.label),
                          ),
                        ];
                  }),
                ),
            ),
        ),
      ...(config.showList === false
        ? []
        : [
            h.details.class("fw-graph__list").children(
              h.summary.children("Graph as a list"),
              h.ul.children(
                ...document.nodes.map((node) =>
                  h.li.children(
                    nodeButton(node, true).children(node.data.label),
                    ...(config.document.nodes.some((child) => child.parentId === node.id)
                      ? [
                          h.button
                            .attr("type", "button")
                            .attr(
                              "aria-expanded",
                              model.collapsedIds.includes(node.id) ? "false" : "true",
                            )
                            .on("click", send(Message.ToggledNode({ id: node.id })))
                            .children(model.collapsedIds.includes(node.id) ? "Expand" : "Collapse"),
                        ]
                      : []),
                    h.ul.children(
                      ...document.edges
                        .filter((edge) => edge.source.nodeId === node.id)
                        .map((edge) =>
                          h.li.children(
                            `${edge.data.label ?? "To"}: ${document.nodes.find((target) => target.id === edge.target.nodeId)?.data.label ?? edge.target.nodeId}`,
                          ),
                        ),
                    ),
                  ),
                ),
              ),
            ),
          ]),
    );
};
