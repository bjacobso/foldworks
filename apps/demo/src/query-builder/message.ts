import { UiSchema } from "effect/ui";

import { QueryBuilder } from "@foldworks/query-builder";

export const Message = UiSchema.TaggedEnum({
  GotQueryBuilderMessage: { message: QueryBuilder.Message },
});
export type Message = typeof Message.Type;
