import { Schema as S } from "effect";
import { UiSchema } from "effect/ui";
import { DataGrid } from "@foldworks/data-grid";
import { ValueTree } from "@foldworks/ui";

import { Snapshot } from "./domain";
import { Panel } from "./model";

export const Message = UiSchema.TaggedEnum({
  CompletedFocus: {},
  GotGridMessage: { message: DataGrid.Message },
  GotRecordMessage: { message: ValueTree.Message },
  SelectedWorker: { id: S.String, panel: Panel },
  OpenedPanel: { panel: Panel },
  ChangedState: { value: S.String },
  Previewed: {},
  Discarded: {},
  Applied: {},
  CompletedApply: { snapshot: S.Option(Snapshot), error: S.String },
});
export type Message = typeof Message.Type;
