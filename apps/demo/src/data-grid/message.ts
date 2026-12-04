import { Schema as S } from "effect";
import { UiSchema } from "effect/ui";

import { DataGrid } from "@foldworks/data-grid";

export const Message = UiSchema.TaggedEnum({
  GotGridMessage: { message: DataGrid.Message },
  ChangedEditingMode: { mode: S.Literals(["Immediate", "Batch"]) },
  CompletedSave: DataGrid.Submission.fields,
  GotCoverageGridMessage: { message: DataGrid.Message },
  ChangedCoverageSearch: { search: S.String },
  ToggledCoverageGaps: { gapsOnly: S.Boolean },
});
export type Message = typeof Message.Type;
