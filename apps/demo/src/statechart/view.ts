import { Option } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  ArrowUpRight,
  Boxes,
  ChevronRight,
  Circle,
  CircleDot,
  Columns2,
  LayoutGrid,
  Maximize2,
  Redo2,
  Rewind,
  RotateCcw,
  Scan,
  Square,
  StepBack,
  StepForward,
  StickyNote,
  Undo2,
  Workflow,
  ZoomIn,
  ZoomOut,
  type LucideIconData,
} from "@lucide/icons";
import {
  boundaryPoint,
  Diagram,
  expandRect,
  findAnnotation,
  findEdge,
  findNode,
  nodeAt,
  paintOrder,
  pathForPoints,
  polylineMidpoint,
  rectCenter,
  sidePoint,
  smoothPathForPoints,
  unionRects,
  type DiagramScene,
  type Point,
  type Rect,
  type SceneEdge,
  type SceneNode,
} from "@foldworks/diagram";
import { History } from "@foldworks/history";
import {
  applySx,
  Button as UiButton,
  Field as UiField,
  Icon as UiIcon,
  SegmentedControl as UiSegmentedControl,
  Stepper as UiStepper,
} from "@foldworks/ui";

import {
  activeStates,
  enabledTransitions,
  findMachine,
  isComplete,
  isContainerKind,
  layoutMachine,
  lintMachine,
  operations,
  type MachineDocument,
  type StateKind,
  type StateNode,
} from "./machine";
import { Message } from "./message";
import { REPLAY_BUTTON_ID, REPLAY_ID, type Model, type Replay } from "./model";
import { styles } from "./styles";
import {
  currentDocument,
  currentMachineId,
  currentScene,
  dropContainer,
  eventName,
  labelForKind,
  replayableRun,
  stateNames,
  translated,
} from "./update";

const toCanvasMessage = (message: Diagram.Message): Message =>
  Message.GotCanvasMessage({ message });

type Derived = Readonly<{
  document: MachineDocument;
  scene: DiagramScene;
  dragging: ReadonlySet<string>;
  dropTargetId: string | undefined;
  connection:
    | Readonly<{ from: Point; to: Point; targetId: string | undefined; isValid: boolean }>
    | undefined;
  active: ReadonlySet<string>;
  enabled: ReadonlySet<string>;
  /** While replaying, the transition the current step took. */
  taken: string | undefined;
}>;

/** Derives everything the canvas renders. While dragging, the document is
 *  re-laid out with the dragged elements pinned at their preview positions so
 *  edges and containers follow the pointer. */
const derive = (model: Model): Derived => {
  const document = currentDocument(model);
  const baseScene = currentScene(model);
  const drag = Option.getOrUndefined(Diagram.maybeDragPreview(model.canvas));
  const preview =
    drag === undefined ? undefined : translated(document, baseScene, drag.ids, drag.delta);
  const scene = preview === undefined ? baseScene : layoutMachine(preview, model.direction);
  const [only] = drag?.ids ?? [];
  const container =
    drag === undefined || drag.ids.length !== 1 || only === undefined
      ? undefined
      : dropContainer(document, baseScene, only, drag.drop);
  const dropTargetId =
    typeof container === "string" &&
    (findAnnotation(document, only ?? "") !== undefined ||
      operations.canNest(document, only ?? "", container))
      ? container
      : undefined;
  const link = Option.getOrUndefined(Diagram.maybeConnectionPreview(model.canvas));
  const target = link === undefined ? undefined : nodeAt(baseScene, link.to);
  const simulating = model.mode === "Simulate";
  const step = model.replay?.steps[model.replay.index];
  const configuration = step?.configuration ?? model.configuration;
  return {
    document,
    scene,
    dragging: new Set(drag?.ids ?? []),
    dropTargetId,
    connection:
      link === undefined
        ? undefined
        : {
            from: link.from,
            to: link.to,
            targetId: target?.id,
            isValid:
              target !== undefined &&
              operations.connectionRejection(document, link.source, { nodeId: target.id }) ===
                undefined,
          },
    active: simulating ? activeStates(document, configuration) : new Set(),
    enabled:
      simulating && step === undefined
        ? new Set(enabledTransitions(document, configuration).map((edge) => edge.id))
        : new Set(),
    taken: step?.edgeId ?? undefined,
  };
};

const kindIcons: Record<StateKind, LucideIconData> = {
  initial: CircleDot,
  atomic: Square,
  compound: Boxes,
  parallel: Columns2,
  final: Circle,
  submachine: Workflow,
};

// Canvas -------------------------------------------------------------------

const arrowHead = (points: ReadonlyArray<Point>): string => {
  const tip = points[points.length - 1];
  const before = points[points.length - 2];
  if (tip === undefined || before === undefined) return "";
  const length = Math.max(Math.hypot(tip.x - before.x, tip.y - before.y), 1);
  const ux = (tip.x - before.x) / length;
  const uy = (tip.y - before.y) / length;
  const baseX = tip.x - ux * 9;
  const baseY = tip.y - uy * 9;
  return `M ${tip.x} ${tip.y} L ${baseX - uy * 4.5} ${baseY + ux * 4.5} L ${baseX + uy * 4.5} ${baseY - ux * 4.5} Z`;
};

const edgePath = (edge: SceneEdge) =>
  edge.shape === "Curve" ? smoothPathForPoints(edge.points) : pathForPoints(edge.points, 8);

const edgeAnchor = (edge: SceneEdge): Point =>
  edge.labelPosition ?? polylineMidpoint(edge.points) ?? { x: 0, y: 0 };

const attachmentTarget = (scene: DiagramScene, id: string): Rect | Point | undefined =>
  scene.nodes.get(id) ?? scene.edges.find((edge) => edge.id === id)?.labelPosition;

const edgeLayerView = (
  model: Model,
  derived: Derived,
  h: Html.H<Message>,
): View.Content<Message> => {
  const { document, scene } = derived;
  const simulating = model.mode === "Simulate";
  const attachments = scene.annotations.flatMap((annotation) =>
    annotation.attachedTo.flatMap((targetId) => {
      const target = attachmentTarget(scene, targetId);
      if (target === undefined) return [];
      const targetCenter = "width" in target ? rectCenter(target) : target;
      const from = boundaryPoint(annotation, targetCenter);
      const to = "width" in target ? boundaryPoint(target, rectCenter(annotation)) : target;
      return [
        h.path
          .key(`attachment:${annotation.id}:${targetId}`)
          .attr("d", `M ${from.x} ${from.y} L ${to.x} ${to.y}`)
          .pipe(applySx(styles.attachment)),
      ];
    }),
  );

  const edges = scene.edges.flatMap((edge) => {
    const transition = findEdge(document, edge.id);
    if (transition === undefined) return [];
    const isSelected = Diagram.isSelected(model.canvas, edge.id);
    const isEnabled = derived.enabled.has(edge.id);
    const isTaken = derived.taken === edge.id;
    const isDimmed = simulating && !isEnabled && !isTaken;
    const anchor = edgeAnchor(edge);
    return [
      h.path
        .key(`edge:${edge.id}`)
        .attr("d", edgePath(edge))
        .pipe(
          applySx(
            styles.edgePath,
            isSelected && styles.edgeSelected,
            isEnabled && styles.edgeEnabled,
            isTaken && styles.edgeTaken,
            isDimmed && styles.edgeDimmed,
          ),
        )
        .attr("data-edge-id", edge.id)
        .attr("data-taken", isTaken ? "true" : "false"),
      h.path
        .key(`arrow:${edge.id}`)
        .attr("d", arrowHead(edge.points))
        .pipe(
          applySx(
            styles.edgeArrow,
            isSelected && styles.arrowSelected,
            isEnabled && styles.arrowEnabled,
            isTaken && styles.arrowEnabled,
            isDimmed && styles.edgeDimmed,
          ),
        ),
      h.path
        .key(`hit:${edge.id}`)
        .attr("d", edgePath(edge))
        .pipe(applySx(styles.edgeHit))
        .on("pointerdown", (event) =>
          event.button === 0
            ? toCanvasMessage(
                Diagram.Message.PressedElement({
                  id: edge.id,
                  isMovable: false,
                  clientX: event.x,
                  clientY: event.y,
                  anchorX: anchor.x,
                  anchorY: anchor.y,
                }),
              )
            : undefined,
        ),
    ];
  });

  const connection = derived.connection;
  const preview =
    connection === undefined
      ? []
      : [
          h.path
            .key("connection-preview")
            .attr(
              "d",
              `M ${connection.from.x} ${connection.from.y} L ${connection.to.x} ${connection.to.y}`,
            )
            .pipe(
              applySx(
                styles.preview,
                connection.targetId !== undefined && !connection.isValid && styles.previewInvalid,
              ),
            ),
        ];

  // Size the layer to the scene (plus room for the connection preview) so
  // negative coordinates, such as self-loops above the top row, stay visible.
  const pad = 80;
  const bounds = expandRect(
    connection === undefined
      ? scene.bounds
      : (unionRects([scene.bounds, { ...connection.to, width: 0, height: 0 }]) ?? scene.bounds),
    pad,
  );
  return h.svg
    .pipe(applySx(styles.edgeLayer))
    .attr("viewBox", `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`)
    .attr("width", `${bounds.width}`)
    .attr("height", `${bounds.height}`)
    .style({ transform: `translate(${bounds.x}px, ${bounds.y}px)` })
    .attr("aria-hidden", "true")
    .children(...attachments, ...edges, ...preview);
};

const portAnchor = (model: Model, node: SceneNode): Point =>
  sidePoint(node, model.direction === "Down" ? "Bottom" : "Right");

const stateView = (
  model: Model,
  derived: Derived,
  sceneNode: SceneNode,
  state: StateNode,
  h: Html.H<Message>,
): View.Content<Message> => {
  const { kind, name } = state.data;
  const editing = model.mode === "Edit";
  const isSelected = Diagram.isSelected(model.canvas, state.id);
  const isContainer = isContainerKind(kind);
  const isActive = derived.active.has(state.id);
  const connection = derived.connection;
  const portPoint = portAnchor(model, sceneNode);
  const machine =
    state.data.machineId === undefined
      ? undefined
      : findMachine(model.library, state.data.machineId);
  const header =
    kind === "initial" || kind === "final"
      ? []
      : [
          h.div.pipe(applySx(isContainer ? styles.containerHeader : styles.nodeHeader)).children(
            h.span.pipe(applySx(styles.nodeName)).children(name),
            kind === "submachine"
              ? h.button
                  .pipe(applySx(styles.openButton))
                  .attr("type", "button")
                  .attr("aria-label", `Open ${machine?.name ?? "submachine"}`)
                  .on("click", Message.ClickedOpenSubmachine({ stateId: state.id }))
                  .children(`Open ${machine?.name ?? ""}`.trim())
              : h.span
                  .pipe(applySx(styles.nodeKind))
                  .children(kind === "atomic" ? "" : kind === "parallel" ? "parallel" : "compound"),
          ),
        ];
  const port =
    editing && kind !== "final"
      ? [
          h.span
            .pipe(applySx(styles.port, isSelected && styles.portVisible))
            .style({
              left: model.direction === "Down" ? "50%" : "100%",
              top: model.direction === "Down" ? "100%" : "50%",
            })
            .pipe(
              Diagram.portAttributes({
                model: model.canvas,
                toParentMessage: toCanvasMessage,
                source: { nodeId: state.id },
                anchor: portPoint,
                label: `Drag to add a transition from ${name}`,
              }),
            ),
        ]
      : [];

  return h.div
    .key(`state:${state.id}`)
    .pipe(
      applySx(
        styles.node,
        isContainer && styles.container,
        kind === "parallel" && styles.parallel,
        kind === "submachine" && styles.submachine,
        kind === "initial" && styles.pseudo,
        kind === "final" && styles.final,
        isSelected && styles.selected,
        derived.dragging.has(state.id) && styles.dragging,
        derived.dropTargetId === state.id && styles.dropTarget,
        connection?.targetId === state.id &&
          (connection.isValid ? styles.connectTarget : styles.connectInvalid),
        isActive && (isContainer ? styles.activeContainer : styles.active),
      ),
    )
    .style({
      height: `${sceneNode.height}px`,
      transform: `translate(${sceneNode.x}px, ${sceneNode.y}px)`,
      width: `${sceneNode.width}px`,
    })
    .attr("data-state-id", state.id)
    .attr("data-state-kind", kind)
    .attr("data-active", isActive ? "true" : "false")
    .pipe(
      Diagram.elementAttributes({
        model: model.canvas,
        toParentMessage: toCanvasMessage,
        id: state.id,
        anchor: rectCenter(sceneNode),
        isMovable: editing,
        label: `${labelForKind(kind)}: ${name}${isActive ? ", active" : ""}`,
      }),
    )
    .children(...header, ...port);
};

const labelView = (
  model: Model,
  derived: Derived,
  edge: SceneEdge,
  h: Html.H<Message>,
): View.Input<Message> => {
  const transition = findEdge(derived.document, edge.id);
  if (
    transition === undefined ||
    (transition.data.event === "" && transition.data.guard === undefined)
  ) {
    return null;
  }
  const anchor = edgeAnchor(edge);
  const isEnabled = derived.enabled.has(edge.id);
  const isTaken = derived.taken === edge.id;
  return h.div
    .key(`label:${edge.id}`)
    .pipe(
      applySx(
        styles.label,
        Diagram.isSelected(model.canvas, edge.id) && styles.labelSelected,
        isEnabled && styles.labelEnabled,
        isTaken && styles.labelTaken,
      ),
    )
    .style({ transform: `translate(${anchor.x}px, ${anchor.y}px) translate(-50%, -50%)` })
    .attr("data-transition-id", edge.id)
    .attr("data-enabled", isEnabled ? "true" : "false")
    .attr("data-taken", isTaken ? "true" : "false")
    .pipe(
      Diagram.elementAttributes({
        model: model.canvas,
        toParentMessage: toCanvasMessage,
        id: edge.id,
        anchor,
        isMovable: false,
        label: `Transition ${transition.data.event}${isEnabled ? ", enabled. Press Enter to fire." : isTaken ? ", taken in this step" : ""}`,
      }),
    )
    .children(
      transition.data.event,
      transition.data.guard === undefined
        ? null
        : h.span
            .pipe(applySx(styles.guard, isTaken && styles.guardTaken))
            .children(`[${transition.data.guard}]`),
    );
};

const noteView = (
  model: Model,
  derived: Derived,
  annotation: DiagramScene["annotations"][number],
  h: Html.H<Message>,
): View.Input<Message> => {
  const note = findAnnotation(derived.document, annotation.id);
  if (note === undefined) return null;
  return h.div
    .key(`note:${annotation.id}`)
    .pipe(
      applySx(
        styles.note,
        Diagram.isSelected(model.canvas, annotation.id) && styles.selected,
        derived.dragging.has(annotation.id) && styles.dragging,
      ),
    )
    .style({
      height: `${annotation.height}px`,
      transform: `translate(${annotation.x}px, ${annotation.y}px)`,
      width: `${annotation.width}px`,
    })
    .attr("data-note-id", annotation.id)
    .pipe(
      Diagram.elementAttributes({
        model: model.canvas,
        toParentMessage: toCanvasMessage,
        id: annotation.id,
        anchor: rectCenter(annotation),
        isMovable: model.mode === "Edit",
        label: `Note: ${note.data.text}`,
      }),
    )
    .children(note.data.text);
};

const zoomBarView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div.pipe(applySx(styles.zoomBar)).children(
    UiButton.view(
      {
        icon: ZoomOut,
        ariaLabel: "Zoom out",
        variant: "ghost",
        size: "icon",
        onClick: toCanvasMessage(Diagram.Message.ClickedZoomOut()),
      },
      h,
    ),
    h.span
      .pipe(applySx(styles.zoomValue))
      .children(`${Math.round(model.canvas.viewport.zoom * 100)}%`),
    UiButton.view(
      {
        icon: ZoomIn,
        ariaLabel: "Zoom in",
        variant: "ghost",
        size: "icon",
        onClick: toCanvasMessage(Diagram.Message.ClickedZoomIn()),
      },
      h,
    ),
    UiButton.view(
      {
        icon: Maximize2,
        ariaLabel: "Fit to view",
        variant: "ghost",
        size: "icon",
        onClick: Message.ClickedFit(),
        attrs: { title: "Fit to view" },
      },
      h,
    ),
  );

const breadcrumbsView = (
  model: Model,
  derived: Derived,
  h: Html.H<Message>,
): View.Content<Message> => {
  const states = derived.document.nodes.filter((node) => node.data.kind !== "initial").length;
  return h.nav
    .pipe(applySx(styles.breadcrumbs))
    .attr("aria-label", "Machine path")
    .children(
      ...model.path.flatMap((machineId, index) => {
        const machine = findMachine(model.library, machineId);
        const isCurrent = index === model.path.length - 1;
        const crumb = h.button
          .pipe(applySx(styles.crumb, isCurrent && styles.crumbCurrent))
          .attr("type", "button");
        return [
          index === 0
            ? null
            : h.span
                .pipe(applySx(styles.crumbSeparator))
                .attr("aria-hidden", "true")
                .children(UiIcon.view({ icon: ChevronRight, size: 12 }, h)),
          (isCurrent
            ? crumb.attr("aria-current", "page")
            : crumb.on("click", Message.ClickedBreadcrumb({ index }))
          ).children(machine?.name ?? machineId),
        ];
      }),
      h.span
        .pipe(applySx(styles.crumbMeta))
        .children(
          `${states} states · ${derived.document.edges.length} transitions · ${derived.document.annotations.length} notes`,
        ),
    );
};

const canvasView = (model: Model, derived: Derived, h: Html.H<Message>): View.Content<Message> => {
  const nodes = paintOrder(derived.scene).flatMap((sceneNode) => {
    const state = findNode(derived.document, sceneNode.id);
    return state === undefined ? [] : [stateView(model, derived, sceneNode, state, h)];
  });
  return h.div.pipe(applySx(styles.stage)).children(
    breadcrumbsView(model, derived, h),
    h.div
      .pipe(
        applySx(styles.viewport, model.canvas.gesture._tag === "Panning" && styles.viewportPanning),
      )
      .attr("data-statechart-canvas", "true")
      .attr("data-mode", model.mode.toLowerCase())
      .pipe(Diagram.canvasAttributes({ model: model.canvas, toParentMessage: toCanvasMessage }))
      .children(
        h.div
          .pipe(applySx(styles.world))
          .style({ transform: Diagram.worldTransform(model.canvas) })
          .children(
            edgeLayerView(model, derived, h),
            ...nodes,
            ...derived.scene.annotations.map((annotation) =>
              noteView(model, derived, annotation, h),
            ),
            ...derived.scene.edges.map((edge) => labelView(model, derived, edge, h)),
          ),
        zoomBarView(model, h),
        h.div
          .pipe(applySx(styles.hint))
          .children(
            model.mode === "Edit"
              ? "Drag states into compound states · drag a handle to connect · Delete removes"
              : model.replay === null
                ? "Click a highlighted transition to fire it"
                : "Arrow keys step · Home and End jump · Esc returns to live",
          ),
      ),
  );
};

// Inspector ----------------------------------------------------------------

const section = (
  title: string,
  children: ReadonlyArray<View.Input<Message>>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.section
    .pipe(applySx(styles.paletteSection))
    .children(h.p.pipe(applySx(styles.eyebrow)).children(title), ...children);

const simulationView = (
  model: Model,
  derived: Derived,
  h: Html.H<Message>,
): View.Content<Message> => {
  const enabled = enabledTransitions(derived.document, model.configuration);
  const complete = isComplete(derived.document, model.configuration);
  const names = model.configuration.map((id) => findNode(derived.document, id)?.data.name ?? id);
  const replayable = replayableRun(model);
  return section(
    "Simulation",
    [
      h.p
        .pipe(applySx(styles.muted))
        .children(
          complete
            ? `Reached ${names.join(", ")}. The machine is done.`
            : `Active: ${names.join(", ") || "none"}`,
        ),
      h.ul.pipe(applySx(styles.list)).children(
        ...enabled
          .filter((edge) => edge.data.event !== "")
          .map((edge) =>
            h.li.children(
              h.button
                .pipe(applySx(styles.listButton, styles.eventButton))
                .attr("type", "button")
                .on("click", Message.ClickedFireTransition({ edgeId: edge.id }))
                .attr("data-fire-transition", edge.id)
                .children(
                  edge.data.event,
                  h.span
                    .pipe(applySx(styles.muted))
                    .children(
                      `→ ${findNode(derived.document, edge.target.nodeId)?.data.name ?? ""}`,
                    ),
                ),
            ),
          ),
      ),
      model.run.length === 0
        ? ""
        : h.ol
            .pipe(applySx(styles.log))
            .children(
              ...model.run
                .slice(-12)
                .map((step) =>
                  h.li.children(
                    `${eventName(derived.document, step.edgeId)} → ${stateNames(derived.document, step.configuration)}`,
                  ),
                ),
            ),
      h.div.pipe(applySx(styles.actions)).children(
        UiButton.view(
          {
            label: "Restart",
            icon: RotateCcw,
            variant: "outline",
            size: "sm",
            onClick: Message.ClickedRestartSimulation(),
          },
          h,
        ),
        UiButton.view(
          {
            label: replayable?.source === "Sample" ? "Replay sample run" : "Replay run",
            icon: Rewind,
            variant: "outline",
            size: "sm",
            isDisabled: replayable === undefined,
            onClick: Message.ClickedReplay(),
            attrs: { id: REPLAY_BUTTON_ID },
          },
          h,
        ),
      ),
    ],
    h,
  );
};

/**
 * Stepping through a run with `Stepper` as the playhead. The canvas shows the
 * current step: its transition is highlighted and the states it left active
 * are marked. The live simulation is untouched until the replay ends.
 */
const replayView = (
  replay: Replay,
  derived: Derived,
  h: Html.H<Message>,
): View.Content<Message> => {
  const { document } = derived;
  const last = replay.steps.length - 1;
  return h.section
    .attr("id", REPLAY_ID)
    .pipe(applySx(styles.paletteSection, styles.replay))
    .attr("tabindex", "-1")
    .attr("aria-label", "Replay")
    .children(
      h.p.pipe(applySx(styles.eyebrow)).children("Replay"),
      h.div.pipe(applySx(styles.replayHeading)).children(
        h.h2
          .pipe(applySx(styles.heading))
          .children(replay.source === "Run" ? "This run" : "Sample run"),
        h.span
          .pipe(applySx(styles.muted))
          .attr("data-replay-position", "true")
          .children(`Step ${replay.index + 1} of ${replay.steps.length}`),
      ),
      h.div
        .pipe(applySx(styles.actions))
        .attr("role", "group")
        .attr("aria-label", "Replay controls")
        .children(
          UiButton.view(
            {
              label: "Previous",
              icon: StepBack,
              variant: "outline",
              size: "sm",
              isDisabled: replay.index === 0,
              onClick: Message.SteppedReplay({ by: -1 }),
            },
            h,
          ),
          UiButton.view(
            {
              label: "Next",
              icon: StepForward,
              variant: "outline",
              size: "sm",
              isDisabled: replay.index >= last,
              onClick: Message.SteppedReplay({ by: 1 }),
            },
            h,
          ),
          UiButton.view(
            {
              label: "Back to live",
              variant: "ghost",
              size: "sm",
              onClick: Message.StoppedReplay(),
            },
            h,
          ),
        ),
      UiStepper.view(
        {
          steps: replay.steps.map((step, index) => ({
            id: String(index),
            label: eventName(document, step.edgeId),
            description: `→ ${stateNames(document, step.configuration)}`,
          })),
          currentStepId: String(replay.index),
          orientation: "vertical",
          ariaLabel: "Run steps",
          onSelect: (id) => Message.SelectedReplayStep({ index: Number(id) }),
        },
        h,
      ),
    );
};

/** Keys that move the replay playhead while focus is in the workspace. */
const replayKey = (replay: Replay, key: string): Message | undefined => {
  switch (key) {
    case "ArrowUp":
    case "ArrowLeft":
      return Message.SteppedReplay({ by: -1 });
    case "ArrowDown":
    case "ArrowRight":
      return Message.SteppedReplay({ by: 1 });
    case "Home":
      return Message.SelectedReplayStep({ index: 0 });
    case "End":
      return Message.SelectedReplayStep({ index: replay.steps.length - 1 });
    case "Escape":
      return Message.StoppedReplay();
    default:
      return undefined;
  }
};

const overviewView = (
  model: Model,
  derived: Derived,
  h: Html.H<Message>,
): View.Content<Message> => {
  const machine = findMachine(model.library, currentMachineId(model));
  const issues = machine === undefined ? [] : lintMachine(model.library, machine);
  const count = (predicate: (node: StateNode) => boolean) =>
    derived.document.nodes.filter(predicate).length;
  return h.div.children(
    section(
      "Machine",
      [
        h.h2.pipe(applySx(styles.heading)).children(machine?.name ?? "Machine"),
        h.div.pipe(applySx(styles.stats)).children(
          ...(
            [
              ["States", count((node) => node.data.kind !== "initial")],
              ["Nested", count((node) => node.parentId !== undefined)],
              ["Submachines", count((node) => node.data.kind === "submachine")],
            ] as const
          ).map(([label, value]) =>
            h.div
              .pipe(applySx(styles.stat))
              .children(
                h.span.pipe(applySx(styles.statValue)).children(`${value}`),
                h.span.pipe(applySx(styles.statLabel)).children(`${label}`),
              ),
          ),
        ),
        h.p
          .pipe(applySx(styles.muted))
          .children(
            "One diagram document: states nest through parentId, transitions may form cycles and self-loops, and notes sit beside the graph.",
          ),
      ],
      h,
    ),
    section(
      issues.length === 0 ? "No issues" : `${issues.length} issue${issues.length === 1 ? "" : "s"}`,
      [
        issues.length === 0
          ? h.p
              .pipe(applySx(styles.muted))
              .children("Every state is reachable and every container has an initial state.")
          : h.ul.pipe(applySx(styles.list)).children(
              ...issues.map((issue) =>
                h.li.children(
                  h.button
                    .pipe(applySx(styles.listButton, styles.issue))
                    .attr("type", "button")
                    .on("click", Message.ClickedSelectElement({ id: issue.elementId }))
                    .children(issue.message),
                ),
              ),
            ),
      ],
      h,
    ),
  );
};

const stateInspector = (
  model: Model,
  state: StateNode,
  derived: Derived,
  h: Html.H<Message>,
): View.Content<Message> => {
  const others = model.library.machines.filter((machine) => machine.id !== currentMachineId(model));
  const parent =
    state.parentId === undefined ? undefined : findNode(derived.document, state.parentId);
  const editing = model.mode === "Edit";
  return section(
    labelForKind(state.data.kind),
    [
      UiField.input(
        {
          id: "statechart-state-name",
          label: "Name",
          value: state.data.name,
          isDisabled: !editing,
          onInput: (value) => Message.ChangedStateName({ value }),
        },
        h,
      ),
      UiField.select(
        {
          id: "statechart-state-kind",
          label: "Kind",
          value: state.data.kind,
          isDisabled: !editing,
          onChange: (value) => Message.ChangedStateKind({ value }),
          options: (
            ["atomic", "compound", "parallel", "final", "submachine", "initial"] as const
          ).map((kind) => ({
            value: kind,
            label: labelForKind(kind),
          })),
        },
        h,
      ),
      state.data.kind === "submachine"
        ? UiField.select(
            {
              id: "statechart-submachine",
              label: "Runs machine",
              value: state.data.machineId ?? "",
              isDisabled: !editing,
              onChange: (value) => Message.ChangedSubmachine({ value }),
              options: others.map((machine) => ({ value: machine.id, label: machine.name })),
            },
            h,
          )
        : "",
      state.data.kind === "submachine"
        ? UiButton.view(
            {
              label: "Open submachine",
              icon: ArrowUpRight,
              variant: "outline",
              size: "sm",
              onClick: Message.ClickedOpenSubmachine({ stateId: state.id }),
            },
            h,
          )
        : "",
      h.p
        .pipe(applySx(styles.muted))
        .children(
          parent === undefined ? "Top-level state." : `Nested in ${parent.data.name}.`,
          " ",
          `${derived.document.edges.filter((edge) => edge.source.nodeId === state.id).length} outgoing, `,
          `${derived.document.edges.filter((edge) => edge.target.nodeId === state.id).length} incoming.`,
        ),
      editing
        ? UiButton.view(
            {
              label: "Delete state",
              variant: "danger",
              isFullWidth: true,
              onClick: Message.ClickedDeleteSelection(),
            },
            h,
          )
        : "",
    ],
    h,
  );
};

const transitionInspector = (
  model: Model,
  edgeId: string,
  derived: Derived,
  h: Html.H<Message>,
): View.Input<Message> => {
  const edge = findEdge(derived.document, edgeId);
  if (edge === undefined) return null;
  const source = findNode(derived.document, edge.source.nodeId)?.data.name ?? "?";
  const target = findNode(derived.document, edge.target.nodeId)?.data.name ?? "?";
  const editing = model.mode === "Edit";
  return section(
    "Transition",
    [
      h.p
        .pipe(applySx(styles.muted))
        .children(
          edge.source.nodeId === edge.target.nodeId
            ? `${source} → itself`
            : `${source} → ${target}`,
        ),
      UiField.input(
        {
          id: "statechart-transition-event",
          label: "Event",
          value: edge.data.event,
          isDisabled: !editing,
          onInput: (value) => Message.ChangedTransitionEvent({ value }),
        },
        h,
      ),
      UiField.input(
        {
          id: "statechart-transition-guard",
          label: "Guard",
          value: edge.data.guard ?? "",
          placeholder: "Optional condition",
          isDisabled: !editing,
          onInput: (value) => Message.ChangedTransitionGuard({ value }),
        },
        h,
      ),
      editing
        ? UiButton.view(
            {
              label: "Delete transition",
              variant: "danger",
              isFullWidth: true,
              onClick: Message.ClickedDeleteSelection(),
            },
            h,
          )
        : "",
    ],
    h,
  );
};

const noteInspector = (
  model: Model,
  noteId: string,
  derived: Derived,
  h: Html.H<Message>,
): View.Input<Message> => {
  const note = findAnnotation(derived.document, noteId);
  if (note === undefined) return null;
  return section(
    "Note",
    [
      UiField.textarea(
        {
          id: "statechart-note-text",
          label: "Text",
          value: note.data.text,
          minRows: 4,
          isDisabled: model.mode !== "Edit",
          onInput: (value) => Message.ChangedNoteText({ value }),
        },
        h,
      ),
      h.p
        .pipe(applySx(styles.muted))
        .children(
          (note.attachedTo ?? []).length === 0
            ? "A free-floating note."
            : `Attached to ${(note.attachedTo ?? [])
                .map(
                  (id) =>
                    findNode(derived.document, id)?.data.name ??
                    findEdge(derived.document, id)?.data.event ??
                    id,
                )
                .join(", ")}.`,
        ),
      model.mode === "Edit"
        ? UiButton.view(
            {
              label: "Delete note",
              variant: "danger",
              isFullWidth: true,
              onClick: Message.ClickedDeleteSelection(),
            },
            h,
          )
        : "",
    ],
    h,
  );
};

const inspectorView = (
  model: Model,
  derived: Derived,
  h: Html.H<Message>,
): View.Content<Message> => {
  const [selected] = model.canvas.selection;
  const state = selected === undefined ? undefined : findNode(derived.document, selected);
  const detail =
    selected === undefined
      ? overviewView(model, derived, h)
      : state !== undefined
        ? stateInspector(model, state, derived, h)
        : findEdge(derived.document, selected) !== undefined
          ? transitionInspector(model, selected, derived, h)
          : noteInspector(model, selected, derived, h);
  return h.aside
    .pipe(applySx(styles.inspector))
    .attr("aria-label", "Statechart inspector")
    .children(
      model.mode !== "Simulate"
        ? null
        : model.replay === null
          ? simulationView(model, derived, h)
          : replayView(model.replay, derived, h),
      detail,
    );
};

// Palette and toolbar ------------------------------------------------------

const paletteItems: ReadonlyArray<
  Readonly<{ kind: StateKind; label: string; description: string }>
> = [
  { kind: "atomic", label: "State", description: "A leaf state" },
  { kind: "compound", label: "Compound state", description: "Nests child states" },
  { kind: "parallel", label: "Parallel state", description: "Runs regions together" },
  { kind: "initial", label: "Initial state", description: "Entry point of a level" },
  { kind: "final", label: "Final state", description: "Completes a level" },
  { kind: "submachine", label: "Submachine", description: "Runs another machine" },
];

const paletteButton = (
  icon: LucideIconData,
  label: string,
  description: string,
  onClick: Message,
  isDisabled: boolean,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.li.children(
    h.button
      .pipe(applySx(styles.paletteButton))
      .attr("type", "button")
      .on("click", onClick)
      .disabled(isDisabled)
      .attr("data-palette-item", label)
      .children(
        h.span
          .pipe(applySx(styles.paletteIcon))
          .children(UiIcon.view({ icon, size: 15, strokeWidth: 2.1 }, h)),
        h.span.children(
          h.p.pipe(applySx(styles.paletteName)).children(label),
          h.p.pipe(applySx(styles.paletteDescription)).children(description),
        ),
      ),
  );

const paletteView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const editing = model.mode === "Edit";
  return h.div.children(
    h.div
      .pipe(applySx(styles.paletteSection))
      .children(
        h.p.pipe(applySx(styles.paletteLabel)).children("Add to selection"),
        h.ul
          .pipe(applySx(styles.paletteList))
          .children(
            ...paletteItems.map((item) =>
              paletteButton(
                kindIcons[item.kind],
                item.label,
                item.description,
                Message.ClickedAddState({ kind: item.kind }),
                !editing,
                h,
              ),
            ),
            paletteButton(
              StickyNote,
              "Note",
              "Annotate the selection",
              Message.ClickedAddNote(),
              !editing,
              h,
            ),
          ),
      ),
    h.div
      .pipe(applySx(styles.paletteSection))
      .children(
        h.p.pipe(applySx(styles.paletteLabel)).children("Machines"),
        h.ul
          .pipe(applySx(styles.paletteList))
          .children(
            ...model.library.machines.map((machine) =>
              paletteButton(
                machine.id === model.library.rootMachineId ? Workflow : Scan,
                machine.name,
                machine.id === currentMachineId(model)
                  ? "Editing"
                  : `${machine.document.nodes.filter((node) => node.data.kind !== "initial").length} states`,
                Message.ClickedOpenMachine({ machineId: machine.id }),
                machine.id === currentMachineId(model),
                h,
              ),
            ),
          ),
      ),
  );
};

const toolbarView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div.pipe(applySx(styles.toolbar)).children(
    UiButton.view(
      {
        icon: Undo2,
        ariaLabel: "Undo",
        variant: "ghost",
        size: "icon",
        isDisabled: !History.canUndo(model.history),
        onClick: Message.ClickedUndo(),
        attrs: { title: "Undo (⌘Z)" },
      },
      h,
    ),
    UiButton.view(
      {
        icon: Redo2,
        ariaLabel: "Redo",
        variant: "ghost",
        size: "icon",
        isDisabled: !History.canRedo(model.history),
        onClick: Message.ClickedRedo(),
        attrs: { title: "Redo (⌘⇧Z)" },
      },
      h,
    ),
    UiSegmentedControl.view(
      {
        value: model.mode,
        ariaLabel: "Statechart mode",
        options: [
          { value: "Edit", label: "Edit" },
          { value: "Simulate", label: "Simulate" },
        ],
        onChange: (mode) => Message.SelectedMode({ mode }),
      },
      h,
    ),
    UiSegmentedControl.view(
      {
        value: model.direction,
        ariaLabel: "Layout direction",
        options: [
          { value: "Down", label: "Top-down" },
          { value: "Right", label: "Left-right" },
        ],
        onChange: (direction) => Message.SelectedDirection({ direction }),
      },
      h,
    ),
    UiButton.view(
      {
        label: "Auto layout",
        icon: LayoutGrid,
        variant: "outline",
        size: "sm",
        isDisabled: model.mode !== "Edit",
        onClick: Message.ClickedAutoLayout(),
      },
      h,
    ),
    UiButton.view(
      {
        label: "Reset",
        icon: RotateCcw,
        ariaLabel: "Reset example",
        variant: "outline",
        size: "sm",
        onClick: Message.ClickedReset(),
      },
      h,
    ),
  );

export type ViewInputs = Readonly<{
  region: "Palette" | "Toolbar" | "Content";
}>;

export const view = (
  model: Model,
  inputs: ViewInputs,
  h: Html.H<Message>,
): View.Content<Message> => {
  switch (inputs.region) {
    case "Palette":
      return paletteView(model, h);
    case "Toolbar":
      return toolbarView(model, h);
    case "Content": {
      const derived = derive(model);
      const replay = model.replay;
      const workspace = h.div.pipe(applySx(styles.workspace));
      return (
        replay === null
          ? workspace
          : workspace.on(
              "keydown",
              ({ key, alt, ctrl, meta }) =>
                alt || ctrl || meta ? undefined : replayKey(replay, key),
              { preventDefault: true },
            )
      ).children(canvasView(model, derived, h), inspectorView(model, derived, h));
    }
  }
};

export const statechartSummary = (model: Model): string => {
  const document = currentDocument(model);
  const machine = findMachine(model.library, currentMachineId(model));
  return `${machine?.name ?? "Machine"} · ${document.nodes.length} states · ${model.library.machines.length} machines`;
};
