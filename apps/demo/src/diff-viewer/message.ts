import { Schema as S } from "effect";
import { UiSchema } from "effect/ui";

export const Message = UiSchema.TaggedEnum({
  SelectedFile: { path: S.String },
  ChangedMode: { mode: S.Literals(["Unified", "Split"]) },
  SelectedLine: { path: S.String, side: S.Literals(["old", "new"]), line: S.Number },
  StartedSelection: { path: S.String, side: S.Literals(["old", "new"]), line: S.Number },
  ExtendedSelection: {
    path: S.String,
    side: S.Literals(["old", "new"]),
    line: S.Number,
    method: S.Literals(["Pointer", "Keyboard"]),
  },
  EndedSelection: {},
  ChangedDraft: { value: S.String },
  SubmittedComment: {},
  CancelledComment: {},
  ToggledViewed: { path: S.String, viewed: S.Boolean },
  ToggledResolved: { id: S.String },
});
export type Message = typeof Message.Type;
