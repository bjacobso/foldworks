import { Schema as S } from "effect";
import { UiSchema } from "effect/ui";
import { Outliner } from "@foldworks/outliner";

export const Message = UiSchema.TaggedEnum({
  GotOutlinerMessage: { message: Outliner.Message },
  ToggledCheckboxes: {},
  ToggledDone: { id: S.String },
});
export type Message = typeof Message.Type;
