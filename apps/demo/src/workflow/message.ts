import { Schema as S } from "effect";
import { UiSchema } from "effect/ui";

import { Workflow } from "@foldworks/workflow";
import { WorkflowOrientation } from "../app/route";

export const Message = UiSchema.TaggedEnum({
  CompletedExportDocument: {},
  CompletedImportDocument: { json: S.String },
  CancelledImportDocument: {},
  FailedImportDocument: { reason: S.String },
  ClickedUndo: {},
  ClickedRedo: {},
  ClickedExportDocument: {},
  ClickedImportDocument: {},
  GotWorkflowMessage: { message: Workflow.Message },
  SelectedOrientation: { orientation: WorkflowOrientation },
  ClosedInspector: {},
  ClickedNode: { nodeId: S.String },
  ClickedQuickAdd: { locationId: S.String },
  ChangedSelectedNodeTitle: { value: S.String },
  ChangedSelectedNodeDescription: { value: S.String },
  ChangedSelectedNodeType: { value: S.String },
  ChangedSelectedNodeSize: { value: S.String },
  ClickedDeleteSelectedNode: {},
  ClickedReset: {},
});
export type Message = typeof Message.Type;

export const OutMessage = UiSchema.TaggedEnum({
  Changed: {},
  RequestedOrientation: { orientation: WorkflowOrientation },
});
export type OutMessage = typeof OutMessage.Type;
