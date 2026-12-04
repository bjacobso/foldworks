import { UiSchema } from "effect/ui";

export const Message = UiSchema.TaggedEnum({
  ToggledCollapsed: {},
  ToggledMobile: {},
  ClosedMobile: {},
});
export type Message = typeof Message.Type;
