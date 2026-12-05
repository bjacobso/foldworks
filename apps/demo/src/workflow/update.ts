import { Effect, Option, Schema as S } from "effect";
import { Command, UiStruct } from "effect/ui";
import { HtmlFiles } from "effect/ui/html";

import { History } from "@foldworks/history";
import { Workflow, applyReorder } from "@foldworks/workflow";

import {
  downloadJson,
  nextWorkflowId,
  parseWorkflowExport,
  serializeWorkflowExport,
} from "../document-storage";
import {
  canMoveNode,
  deleteNode,
  dropLocationFromTarget,
  findNode,
  insertNewNode,
  isNodeKind,
  isNodeSize,
  operations,
  updateNode,
} from "./graph";
import { Message, OutMessage } from "./message";
import { initialDocument, initialModel, type Model } from "./model";
import { nodeTypes } from "./node-types";

type UpdateReturn = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message>> | undefined;
}>;
type ChildUpdateReturn = UpdateReturn &
  Readonly<{
    outMessage?: OutMessage | undefined;
  }>;
type ImportResult = Extract<
  Message,
  {
    readonly _tag: "CompletedImportDocument" | "CancelledImportDocument" | "FailedImportDocument";
  }
>;

const ExportDocument = Command.make(
  "ExportWorkflowDocument",
  { args: { filename: S.String, json: S.String } },
  ({ filename, json }) =>
    Effect.sync(() => {
      downloadJson(filename, json);
      return Message.CompletedExportDocument();
    }),
);

const ImportDocument = Command.make("ImportWorkflowDocument", {}, () =>
  Effect.gen(function* () {
    const filesService = yield* HtmlFiles.Files;
    const { files } = yield* filesService.pick({ accept: ["application/json", ".json"] });
    const selected = files[0];
    if (selected === undefined) return Message.CancelledImportDocument();
    return yield* HtmlFiles.readAsText(selected).pipe(
      Effect.map((json): ImportResult => Message.CompletedImportDocument({ json })),
      Effect.catch(() =>
        Effect.succeed<ImportResult>(
          Message.FailedImportDocument({
            reason: "The selected file could not be read.",
          }),
        ),
      ),
    );
  }),
);

const openInspector = (model: Model): UpdateReturn => ({
  model: UiStruct.evolve(model, {
    inspector: (inspector) => ({ ...inspector, isOpen: true }),
  }),
});

const closeInspector = (model: Model): UpdateReturn => ({
  model: UiStruct.evolve(model, {
    inspector: (inspector) => ({ ...inspector, isOpen: false }),
    selectedNodeId: () => Option.none(),
  }),
});

const commitDrop = (
  previousModel: Model,
  outMessage: Workflow.OutMessage,
  model: Model,
): UpdateReturn =>
  Workflow.OutMessage.match(outMessage, {
    Cancelled: () => ({
      model: UiStruct.evolve(model, {
        announcement: () => "Drag cancelled. The workflow was not changed.",
      }),
    }),
    Reordered: (reordered) => {
      const result = applyReorder({
        document: model.document,
        reordered: Workflow.OutMessage.Reordered(reordered),
        operations,
        createFromPalette: (type) =>
          isNodeKind(type) && nodeTypes[type].palette !== undefined
            ? nodeTypes[type].create(`node-${model.nextId}`)
            : undefined,
      });
      if (result === undefined) {
        const node = findNode(previousModel.document, reordered.itemId);
        return {
          model: UiStruct.evolve(model, {
            announcement: () =>
              node === undefined
                ? "Choose a highlighted insertion point."
                : `${node.data.title} cannot be moved to that location.`,
          }),
        };
      }
      if (result._tag === "Inserted") {
        return {
          model: UiStruct.evolve(model, {
            document: () => result.document,
            nextId: (value) => value + 1,
            revision: (value) => value + 1,
            announcement: () => `${result.element.data.title} added to the workflow.`,
          }),
        };
      }
      const movedNode = findNode(model.document, result.elementId);
      return {
        model: UiStruct.evolve(model, {
          document: () => result.document,
          revision: (value) => value + 1,
          announcement: () => `${movedNode?.data.title ?? "Node"} moved.`,
        }),
      };
    },
  });

const foldWorkflow = (model: Model, workflowMessage: Workflow.Message): UpdateReturn => {
  const result = Workflow.update(model.workflow, workflowMessage);
  const next = UiStruct.evolve(model, { workflow: () => result.model });
  return result.outMessage === undefined
    ? { model: next }
    : commitDrop(model, result.outMessage, next);
};

const updateSelectedNode = (
  model: Model,
  change: Parameters<typeof updateNode>[2],
  shouldRebalance = false,
): UpdateReturn =>
  Option.match(model.selectedNodeId, {
    onNone: () => ({ model }),
    onSome: (nodeId) => {
      const document = updateNode(model.document, nodeId, change);
      return document === undefined
        ? { model }
        : {
            model: UiStruct.evolve(model, {
              document: () => document,
              revision: (value) => (shouldRebalance ? value + 1 : value),
            }),
          };
    },
  });

const coalescingKey = (model: Model, message: Message): string | undefined => {
  const nodeId = Option.getOrUndefined(model.selectedNodeId);
  if (nodeId === undefined) return undefined;
  switch (message._tag) {
    case "ChangedSelectedNodeTitle":
      return `workflow:${nodeId}:title`;
    case "ChangedSelectedNodeDescription":
      return `workflow:${nodeId}:description`;
    default:
      return undefined;
  }
};

const restoreFromHistory = (model: Model, direction: "Undo" | "Redo"): UpdateReturn => {
  const step =
    direction === "Undo"
      ? History.undo(model.workflowHistory, model.document)
      : History.redo(model.workflowHistory, model.document);
  if (step === undefined) return { model };
  const selectedNodeId = Option.getOrUndefined(model.selectedNodeId);
  const keepsSelection =
    selectedNodeId !== undefined && findNode(step.value, selectedNodeId) !== undefined;
  return {
    model: UiStruct.evolve(model, {
      document: () => step.value,
      workflowHistory: () => step.history,
      selectedNodeId: () => (keepsSelection ? model.selectedNodeId : Option.none()),
      inspector: () =>
        keepsSelection ? model.inspector : { id: model.inspector.id, isOpen: false },
      nextId: () => nextWorkflowId(step.value),
      revision: (value) => value + 1,
      announcement: () => `${direction} completed for the workflow.`,
    }),
  };
};

const updateCore = (model: Model, message: Message): UpdateReturn =>
  Message.match(message, {
    CompletedExportDocument: () => ({
      model: UiStruct.evolve(model, { announcement: () => "Workflow JSON exported." }),
    }),
    CancelledImportDocument: () => ({ model }),
    FailedImportDocument: ({ reason }) => ({
      model: UiStruct.evolve(model, { announcement: () => reason }),
    }),
    ClickedUndo: () => restoreFromHistory(model, "Undo"),
    ClickedRedo: () => restoreFromHistory(model, "Redo"),
    ClickedExportDocument: () => ({
      model,
      commands: [
        ExportDocument.make({
          filename: "candidate-workflow.workflow.json",
          json: serializeWorkflowExport(model.document),
        }),
      ],
    }),
    ClickedImportDocument: () => ({ model, commands: [ImportDocument.make()] }),
    CompletedImportDocument: ({ json }) => {
      const document = parseWorkflowExport(json);
      return document === undefined
        ? {
            model: UiStruct.evolve(model, {
              announcement: () => "That file is not a valid workflow export.",
            }),
          }
        : {
            model: UiStruct.evolve(model, {
              document: () => document,
              workflow: (workflow) =>
                Workflow.init({
                  id: workflow.id,
                  orientation: workflow.orientation,
                  activationThreshold: workflow.activationThreshold,
                }),
              selectedNodeId: () => Option.none(),
              inspector: () => ({ id: model.inspector.id, isOpen: false }),
              nextId: () => nextWorkflowId(document),
              revision: (value) => value + 1,
              announcement: () => "Workflow imported.",
            }),
          };
    },
    GotWorkflowMessage: ({ message: workflowMessage }) => foldWorkflow(model, workflowMessage),
    SelectedOrientation: () => ({ model }),
    ClosedInspector: () => closeInspector(model),
    ClickedNode: ({ nodeId }) => {
      const selected = UiStruct.evolve(model, {
        selectedNodeId: () => Option.some(nodeId),
        workflowHistory: (history) => History.breakCoalescing(history),
      });
      return openInspector(selected);
    },
    ClickedQuickAdd: ({ locationId }) => {
      const location = dropLocationFromTarget(locationId);
      if (location === undefined) return { model };
      const inserted = insertNewNode(model.document, location, "action", model.nextId);
      if (inserted === undefined) return { model };
      return openInspector(
        UiStruct.evolve(model, {
          document: () => inserted.document,
          selectedNodeId: () => Option.some(inserted.node.id),
          nextId: (value) => value + 1,
          revision: (value) => value + 1,
          announcement: () => `${inserted.node.data.title} added.`,
        }),
      );
    },
    ChangedSelectedNodeTitle: ({ value }) =>
      updateSelectedNode(model, (node) => ({
        ...node,
        data: { ...node.data, title: value },
      })),
    ChangedSelectedNodeDescription: ({ value }) =>
      updateSelectedNode(model, (node) => ({
        ...node,
        data: { ...node.data, description: value },
      })),
    ChangedSelectedNodeType: ({ value }) =>
      isNodeKind(value)
        ? updateSelectedNode(model, (node) => ({ ...node, type: value }), true)
        : { model },
    ChangedSelectedNodeSize: ({ value }) =>
      isNodeSize(value)
        ? updateSelectedNode(
            model,
            (node) => ({
              ...node,
              data: { ...node.data, size: value },
            }),
            true,
          )
        : { model },
    ClickedDeleteSelectedNode: () =>
      Option.match(model.selectedNodeId, {
        onNone: () => ({ model }),
        onSome: (nodeId) => {
          const selected = findNode(model.document, nodeId);
          const document = deleteNode(model.document, nodeId);
          if (document === undefined) {
            return {
              model: UiStruct.evolve(model, {
                announcement: () => "This structural node cannot be deleted.",
              }),
            };
          }
          return closeInspector(
            UiStruct.evolve(model, {
              document: () => document,
              revision: (value) => value + 1,
              announcement: () => `${selected?.data.title ?? "Node"} deleted.`,
            }),
          );
        },
      }),
    ClickedReset: () => {
      const reset = UiStruct.evolve(model, {
        document: () => initialDocument,
        nextId: () => initialModel.nextId,
        revision: (value) => value + 1,
        announcement: () => "Workflow reset to the example.",
      });
      return model.inspector.isOpen ? closeInspector(reset) : { model: reset };
    },
  });

export const setOrientation = (
  model: Model,
  orientation: Model["workflow"]["orientation"],
): Model =>
  model.workflow.orientation === orientation
    ? model
    : UiStruct.evolve(model, {
        workflow: (workflow) =>
          Workflow.init({
            id: workflow.id,
            orientation,
            activationThreshold: workflow.activationThreshold,
          }),
        workflowHistory: (history) => History.breakCoalescing(history),
        revision: (value) => value + 1,
        announcement: () => `${orientation} workflow layout selected.`,
      });

export const update = (model: Model, message: Message): ChildUpdateReturn => {
  if (message._tag === "SelectedOrientation") {
    return {
      model,
      outMessage: OutMessage.RequestedOrientation({ orientation: message.orientation }),
    };
  }

  const result = updateCore(model, message);
  if (result.model.document === model.document) return result;
  const traversedHistory = message._tag === "ClickedUndo" || message._tag === "ClickedRedo";
  const key = coalescingKey(model, message);
  return {
    ...result,
    model: UiStruct.evolve(result.model, {
      workflowHistory: () =>
        traversedHistory
          ? result.model.workflowHistory
          : History.record(
              model.workflowHistory,
              model.document,
              key === undefined ? {} : { coalescingKey: key },
            ),
    }),
    outMessage: OutMessage.Changed(),
  };
};
