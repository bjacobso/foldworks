import { Schema as S } from "effect";
import { UiSchema } from "effect/ui";
export const Message = UiSchema.TaggedEnum({
  Searched: { query: S.String },
  FilteredModules: { query: S.String },
  SelectedExplorer: { id: S.String },
  SentEvent: { event: S.String },
  Reset: {},
  JumpedTo: { id: S.String },
  CompletedJump: {},
});
export type Message = typeof Message.Type;
