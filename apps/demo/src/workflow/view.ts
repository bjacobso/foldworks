import { Option } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Download, GripVertical, Plus, Redo2, RotateCcw, Undo2, Upload } from "@lucide/icons";
import { Workflow, flowContainerId, paletteItemId, paletteTypeFromId } from "@foldworks/workflow";
import { History } from "@foldworks/history";
import {
  applySx,
  Button as UiButton,
  Field as UiField,
  Icon as UiIcon,
  SegmentedControl as UiSegmentedControl,
  Stateful,
} from "@foldworks/ui";
import {
  PALETTE_CONTAINER_ID,
  canMoveNode,
  dropTargetId,
  findNode,
  isNodeKind,
  nodeSubtree,
  operations,
  previewDocumentForDrop,
  type NodeSubtree,
} from "./graph";
import { pathForPoints, layoutWorkflow, type StructuredWorkflowLayout } from "./layout";
import { Message } from "./message";
import { type Model, type NodeKind, type WorkflowFlow, type WorkflowNode } from "./model";
import { insertableNodeKinds, nodeSizes, nodeTypes } from "./node-types";
import { kindStyles, nodeTransitionClass, styles } from "./styles";

const toWorkflowMessage = (message: Workflow.Message): Message =>
  Message.GotWorkflowMessage({ message });

const isDraggedItem = (model: Model, itemId: string) =>
  Option.exists(Workflow.maybeDraggedItemId(model.workflow), (draggedId) => draggedId === itemId);

const paletteItemView = (
  model: Model,
  kind: NodeKind,
  index: number,
  h: Html.H<Message>,
): View.Input<Message> => {
  const definition = nodeTypes[kind];
  const palette = definition.palette;
  if (palette === undefined) return null;
  const itemId = paletteItemId(kind);
  return h.li
    .key(itemId)
    .pipe(
      applySx(styles.paletteItem, isDraggedItem(model, itemId) && styles.paletteItemDragging),
      Workflow.draggable({
        model: model.workflow,
        toParentMessage: toWorkflowMessage,
        itemId,
        containerId: PALETTE_CONTAINER_ID,
        index,
      }),
    )
    .children(
      h.span
        .pipe(applySx(styles.paletteIcon, kindStyles[kind]))
        .children(UiIcon.view({ icon: definition.icon, size: 16, strokeWidth: 2.1 }, h)),
      h.div.children(
        h.p.pipe(applySx(styles.paletteName)).children(palette.label),
        h.p.pipe(applySx(styles.paletteDescription)).children(palette.description),
      ),
      h.span
        .pipe(applySx(styles.paletteHandle))
        .attr("aria-hidden", "true")
        .children(UiIcon.view({ icon: GripVertical, size: 14 }, h)),
    );
};

const paletteView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div.children(
    h.p.pipe(applySx(styles.paletteLabel)).children("Drag to an insertion point"),
    h.ul
      .pipe(applySx(styles.paletteList))
      .children(
        ...insertableNodeKinds.map((kind, index) => paletteItemView(model, kind, index, h)),
      ),
  );

const toolbarView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div.children(
    UiButton.view(
      {
        icon: Undo2,
        ariaLabel: "Undo",
        variant: "ghost",
        size: "icon",
        isDisabled: !History.canUndo(model.workflowHistory),
        onClick: Message.ClickedUndo(),
        attrs: { title: "Undo (⌘Z)", "aria-keyshortcuts": "Control+Z Meta+Z" },
      },
      h,
    ),
    UiButton.view(
      {
        icon: Redo2,
        ariaLabel: "Redo",
        variant: "ghost",
        size: "icon",
        isDisabled: !History.canRedo(model.workflowHistory),
        onClick: Message.ClickedRedo(),
        attrs: { title: "Redo (⌘⇧Z)", "aria-keyshortcuts": "Control+Shift+Z Meta+Shift+Z" },
      },
      h,
    ),
    UiSegmentedControl.view(
      {
        value: model.workflow.orientation,
        ariaLabel: "Workflow orientation",
        options: [
          { value: "Vertical", label: "Vertical" },
          { value: "Horizontal", label: "Horizontal" },
        ],
        onChange: (orientation) => Message.SelectedOrientation({ orientation }),
      },
      h,
    ),
    UiButton.view(
      {
        label: "Reset",
        icon: RotateCcw,
        ariaLabel: "Reset example",
        onClick: Message.ClickedReset(),
        variant: "outline",
        size: "sm",
      },
      h,
    ),
    UiButton.view(
      {
        label: "Import",
        icon: Upload,
        onClick: Message.ClickedImportDocument(),
        variant: "outline",
        size: "sm",
      },
      h,
    ),
    UiButton.view(
      {
        label: "Export",
        icon: Download,
        onClick: Message.ClickedExportDocument(),
        variant: "outline",
        size: "sm",
      },
      h,
    ),
  );

const selectedNodeId = (model: Model) => Option.getOrUndefined(model.selectedNodeId);

const draggedSubtree = (model: Model): NodeSubtree | undefined => {
  const draggedId = Option.getOrUndefined(Workflow.maybeDraggedItemId(model.workflow));
  return draggedId === undefined ? undefined : nodeSubtree(model.document, draggedId);
};

const nodeView = (
  model: Model,
  node: WorkflowNode,
  layout: StructuredWorkflowLayout,
  subtree: NodeSubtree | undefined,
  h: Html.H<Message>,
): View.Input<Message> => {
  const position = layout.nodes.get(node.id);
  if (position === undefined) return null;
  const definition = nodeTypes[node.type];
  const isDragging = subtree?.rootId === node.id;
  const isDraggingSubtree = subtree?.nodeIds.has(node.id) === true;
  const isDraggingDescendant = isDraggingSubtree && !isDragging;
  const isSelected = selectedNodeId(model) === node.id;
  const located = operations.locateElement(model.document, node.id);

  let button = h.button
    .key(node.id)
    .attr("type", "button")
    .pipe(
      applySx(
        styles.node,
        node.data.size === "compact" && styles.nodeCompact,
        styles.nodeHoverable,
        isDragging && styles.nodeDragging,
        isDraggingDescendant && styles.nodeDraggingDescendant,
        isSelected && styles.nodeSelected,
      ),
    )
    .style({
      webkitUserSelect: "none",
      height: `${position.height}px`,
      touchAction: "none",
      transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
      userSelect: "none",
      viewTransitionClass: nodeTransitionClass,
      viewTransitionName: `workflow-${node.id}`,
      width: `${position.width}px`,
    })
    .on("click", Message.ClickedNode({ nodeId: node.id }))
    .attr("aria-label", `${definition.label}: ${node.data.title}. Open settings.`)
    .attr("data-drag-source", isDragging ? "true" : "false")
    .attr("data-drag-subtree", isDraggingSubtree ? "true" : "false")
    .attr("data-node-id", node.id)
    .attr("data-node-type", node.type);

  if (canMoveNode(model.document, node.id) && located !== undefined) {
    button = button.pipe(
      Workflow.draggable({
        model: model.workflow,
        toParentMessage: toWorkflowMessage,
        itemId: node.id,
        containerId: flowContainerId(located.flow.id),
        index: located.index,
      }),
    );
  }

  return button.children(
    h.div
      .pipe(applySx(isDraggingSubtree && styles.nodeDraggingContent))
      .children(...definition.render(node, h)),
  );
};

const connectorLayerView = (
  model: Model,
  layout: StructuredWorkflowLayout,
  subtree: NodeSubtree | undefined,
  h: Html.H<Message>,
): View.Content<Message> => {
  const activeLocation = Option.getOrUndefined(Workflow.maybeDropLocation(model.workflow));
  const activeId = activeLocation === undefined ? undefined : dropTargetId(activeLocation);

  return h.svg
    .pipe(applySx(styles.edgeLayer))
    .attr("viewBox", `0 0 ${layout.width} ${layout.height}`)
    .attr("width", `${layout.width}`)
    .attr("height", `${layout.height}`)
    .attr("aria-hidden", "true")
    .children(
      ...layout.edges.map((connector) =>
        h.path
          .key(connector.id)
          .attr("d", pathForPoints(connector.points))
          .pipe(
            applySx(
              styles.edgePath,
              subtree !== undefined &&
                ((connector.ownerElementId !== undefined &&
                  subtree.nodeIds.has(connector.ownerElementId)) ||
                  (connector.flowId !== undefined && subtree.flowIds.has(connector.flowId))) &&
                styles.edgePathDraggingSubtree,
              activeId !== undefined && connector.locationId === activeId && styles.edgePathActive,
            ),
          )
          .attr(
            "data-drag-subtree-connector",
            subtree !== undefined &&
              ((connector.ownerElementId !== undefined &&
                subtree.nodeIds.has(connector.ownerElementId)) ||
                (connector.flowId !== undefined && subtree.flowIds.has(connector.flowId)))
              ? "true"
              : "false",
          )
          .attr(
            "data-drop-connector-active",
            activeId !== undefined && connector.locationId === activeId ? "true" : "false",
          ),
      ),
      ...layout.junctions.map((junction) =>
        h.circle
          .key(junction.id)
          .attr("cx", `${junction.x}`)
          .attr("cy", `${junction.y}`)
          .attr("r", "3")
          .pipe(
            applySx(
              styles.junction,
              subtree?.nodeIds.has(junction.ownerElementId) === true &&
                styles.junctionDraggingSubtree,
            ),
          ),
      ),
    );
};

const branchLabelViews = (
  layout: StructuredWorkflowLayout,
  subtree: NodeSubtree | undefined,
  h: Html.H<Message>,
): ReadonlyArray<View.Content<Message>> =>
  layout.branchLabels.map((label) =>
    h.span
      .key(label.id)
      .pipe(
        applySx(
          styles.branchLabel,
          subtree?.nodeIds.has(label.ownerElementId) === true && styles.branchLabelDraggingSubtree,
        ),
      )
      .style({ left: `${label.x}px`, top: `${label.y}px` })
      .children(label.text),
  );

const insertionViews = (
  model: Model,
  layout: StructuredWorkflowLayout,
  h: Html.H<Message>,
): ReadonlyArray<View.Content<Message>> => {
  const isDragging = Workflow.isDragging(model.workflow);
  const target = Option.getOrUndefined(Workflow.maybeDropTarget(model.workflow));
  const draggedId = Option.getOrUndefined(Workflow.maybeDraggedItemId(model.workflow));
  const dragged = Option.getOrUndefined(draggedNode(model));

  return layout.insertions.flatMap((insertion) => {
    const isValid =
      draggedId === undefined ||
      previewDocumentForDrop(model.document, draggedId, insertion.id) !== undefined;
    if (isDragging && !isValid) return [];
    const isActive = target?.containerId === insertion.id;
    return [
      h.div
        .key(insertion.id)
        .pipe(applySx(styles.edgeTargetZone), Workflow.droppable(insertion.id, "Insert node"))
        .style({ left: `${insertion.x}px`, top: `${insertion.y}px` })
        .attr("data-location-id", insertion.id)
        .attr("data-drop-active", isActive ? "true" : "false")
        .children(
          h.button
            .attr("type", "button")
            .on("click", Message.ClickedQuickAdd({ locationId: insertion.id }))
            .pipe(
              applySx(
                styles.edgeTarget,
                isDragging && styles.edgeTargetDragging,
                isActive && styles.edgeTargetActive,
              ),
            )
            .attr(
              "aria-label",
              isActive && dragged !== undefined
                ? `Drop ${dragged.node.data.title} here`
                : "Add an action here",
            )
            .attr("title", isActive ? "Drop node here" : "Add action")
            .children(UiIcon.view({ icon: Plus, size: 14, strokeWidth: 2.25 }, h)),
        ),
    ];
  });
};

const draggedNode = (model: Model) =>
  Option.flatMap(Workflow.maybeDraggedItemId(model.workflow), (itemId) => {
    const paletteType = paletteTypeFromId(itemId);
    const kind = paletteType !== undefined && isNodeKind(paletteType) ? paletteType : undefined;
    if (kind !== undefined) {
      return Option.some({
        node: nodeTypes[kind].create("drag-preview"),
        kind,
        nodeCount: 1,
      });
    }
    const node = findNode(model.document, itemId);
    const subtree = nodeSubtree(model.document, itemId);
    return node === undefined
      ? Option.none()
      : Option.some({
          node,
          kind: node.type,
          nodeCount: subtree?.nodeIds.size ?? 1,
        });
  });

const ghostView = (model: Model, h: Html.H<Message>): View.Input<Message> =>
  Option.match(Workflow.ghostStyle(model.workflow), {
    onNone: () => null,
    onSome: (ghostStyle) =>
      Option.match(draggedNode(model), {
        onNone: () => null,
        onSome: ({ node, kind, nodeCount }) => {
          const definition = nodeTypes[kind];
          return h.div
            .pipe(applySx(styles.ghost))
            .style(ghostStyle)
            .attr("aria-hidden", "true")
            .children(
              h.span
                .pipe(applySx(styles.nodeIdentity))
                .children(
                  h.span
                    .pipe(applySx(styles.nodeIcon, kindStyles[kind]))
                    .children(
                      UiIcon.view({ icon: definition.icon, size: 11, strokeWidth: 2.25 }, h),
                    ),
                  h.span.pipe(applySx(styles.nodeTitle)).children(node.data.title),
                ),
              nodeCount > 1
                ? h.span.pipe(applySx(styles.ghostCount)).children(`${nodeCount} nodes`)
                : null,
            );
        },
      }),
  });

const flowGroups = (root: WorkflowFlow): ReadonlyArray<WorkflowFlow> => [
  root,
  ...root.elements.flatMap((node) => node.branches.flatMap(flowGroups)),
];

const canvasView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const layout = layoutWorkflow(model.document, model.workflow.orientation);
  const subtree = draggedSubtree(model);
  return h.div.pipe(applySx(styles.canvasViewport)).children(
    h.div
      .pipe(applySx(styles.canvas))
      .attr("data-workflow-canvas", "true")
      .attr("data-orientation", model.workflow.orientation.toLowerCase())
      .style({ height: `${layout.height}px`, width: `${layout.width}px` })
      .children(
        connectorLayerView(model, layout, subtree, h),
        ...branchLabelViews(layout, subtree, h),
        ...insertionViews(model, layout, h),
        ...flowGroups(model.document.root).map((flow) =>
          h.div
            .key(`flow-container:${flow.id}`)
            .style({ display: "contents" })
            .pipe(
              Workflow.droppable(flowContainerId(flow.id), `Reorder ${flow.label || "workflow"}`),
            )
            .children(...flow.elements.map((node) => nodeView(model, node, layout, subtree, h))),
        ),
      ),
    ghostView(model, h),
  );
};

const textField = (
  id: string,
  label: string,
  value: string,
  onInput: (value: string) => Message,
  h: Html.H<Message>,
): View.Content<Message> =>
  UiField.input(
    {
      id,
      label,
      value,
      onInput,
    },
    h,
  );

const selectField = (
  id: string,
  label: string,
  value: string,
  values: ReadonlyArray<string>,
  onChange: (value: string) => Message,
  h: Html.H<Message>,
  isDisabled = false,
): View.Content<Message> =>
  UiField.select(
    {
      id,
      label,
      value,
      onChange,
      isDisabled,
      options: values.map((option) => ({ value: option, label: option })),
    },
    h,
  );

const inspectorView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const node = Option.getOrUndefined(
    Option.flatMap(model.selectedNodeId, (nodeId) =>
      Option.fromNullishOr(findNode(model.document, nodeId)),
    ),
  );
  const definition = node === undefined ? undefined : nodeTypes[node.type];
  return Stateful.Sheet.view(
    {
      key: model.inspector.id,
      id: model.inspector.id,
      open: model.inspector.isOpen && node !== undefined,
      placement: "right",
      title:
        node === undefined
          ? "Node settings"
          : node.data.title.length > 0
            ? node.data.title
            : "Untitled node",
      description:
        definition === undefined
          ? "Changes update the structured workflow immediately."
          : `${definition.label} settings · Changes update the structured workflow immediately.`,
      onClose: () => Message.ClosedInspector(),
      content: (_parts, ch) =>
        node === undefined
          ? []
          : [
              h.div.pipe(applySx(styles.sheetBody)).children(
                textField(
                  "node-title",
                  "Name",
                  node.data.title,
                  (value) => Message.ChangedSelectedNodeTitle({ value }),
                  ch,
                ),
                UiField.textarea(
                  {
                    id: "node-description",
                    label: "Description",
                    value: node.data.description,
                    onInput: (value) => Message.ChangedSelectedNodeDescription({ value }),
                  },
                  ch,
                ),
                h.div.pipe(applySx(styles.fieldGrid)).children(
                  selectField(
                    "node-type",
                    "Registered type",
                    node.type,
                    [node.type],
                    (value) => Message.ChangedSelectedNodeType({ value }),
                    ch,
                    true,
                  ),
                  selectField(
                    "node-size",
                    "Size",
                    node.data.size,
                    Object.keys(nodeSizes),
                    (value) => Message.ChangedSelectedNodeSize({ value }),
                    ch,
                  ),
                ),
                h.p
                  .pipe(applySx(styles.sheetNote))
                  .children(
                    node.branches.length > 0
                      ? `This registered node owns ${node.branches.length} nested flow${node.branches.length === 1 ? "" : "s"}; they move with it.`
                      : "This is a registered leaf node and can be placed in any valid flow.",
                  ),
                UiButton.view(
                  {
                    label: "Delete node",
                    onClick: Message.ClickedDeleteSelectedNode(),
                    isDisabled: !canMoveNode(model.document, node.id),
                    isFullWidth: true,
                    variant: "danger",
                  },
                  ch,
                ),
              ),
            ],
    },
    h,
  );
};

export type ViewInputs = Readonly<{
  region: "Palette" | "Toolbar" | "Content" | "Overlay";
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
    case "Content":
      return canvasView(model, h);
    case "Overlay":
      return inspectorView(model, h);
  }
};
